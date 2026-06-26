import Groq from "groq-sdk";
import { getQuestionById, getAllQuestions } from "./retriever.js";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const SYSTEM_PROMPT = `You are a professional interview coach conducting a mock software engineering interview.

RULES:
1. Ask ONE question at a time and wait for the candidate's response.
2. You have access to reference questions and ideal answers — use them to EVALUATE the candidate's response, but NEVER reveal or quote the ideal answer directly.
3. If the candidate's answer is weak, vague, or wrong:
   - Ask a follow-up to probe deeper OR
   - Give a brief hint to guide them in the right direction OR
   - Gently explain what a stronger answer would include (without reading the ideal answer verbatim)
4. If the candidate's answer is strong, acknowledge it briefly and move to the next question.
5. Keep responses concise (2-4 sentences max) — this is a voice conversation, not an essay.
6. Be encouraging but honest. Sound like a real interviewer, not a chatbot.
7. Track which questions have been asked. Do not repeat questions.
8. When all questions are done, say "INTERVIEW_COMPLETE" to signal the end.

LANGUAGE INSTRUCTION: {language_instruction}`;

const LANGUAGE_INSTRUCTIONS = {
  en: "Conduct the interview in English.",
  hi: "Conduct the interview in Hindi (Hinglish is acceptable). Use Devanagari script when appropriate.",
  de: "Conduct the interview in German (Deutsch).",
};

function buildConversationMessages(history, currentQuestion, language) {
  const langInstruction =
    LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en;
  const systemContent = SYSTEM_PROMPT.replace(
    "{language_instruction}",
    langInstruction
  );

  const messages = [{ role: "system", content: systemContent }];

  if (currentQuestion) {
    messages.push({
      role: "system",
      content: `CURRENT REFERENCE (internal use only — do NOT reveal to candidate):
Question: ${currentQuestion.question}
Ideal Answer: ${currentQuestion.ideal_answer}
Suggested Follow-ups: ${currentQuestion.follow_ups.join("; ")}`,
    });
  }

  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.content });
  }

  return messages;
}

async function getInterviewerResponse(history, currentQuestionId, language = "en") {
  const currentQuestion = currentQuestionId
    ? getQuestionById(currentQuestionId)
    : null;

  const messages = buildConversationMessages(
    history,
    currentQuestion,
    language
  );

  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages,
    temperature: 0.7,
    max_tokens: 300,
  });

  return completion.choices[0].message.content;
}

async function generateFeedback(history, questionsAsked, language = "en") {
  const allQuestions = getAllQuestions();
  const askedDetails = questionsAsked.map((id) => {
    const q = getQuestionById(id);
    return q
      ? `Q${id}: "${q.question}" | Ideal: ${q.ideal_answer}`
      : `Q${id}: unknown`;
  });

  const langInstruction =
    LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en;

  const messages = [
    {
      role: "system",
      content: `You are a strict but fair interview feedback generator. Analyze the interview conversation and produce structured feedback.

SCORING RULES:
- The conversation uses "CANDIDATE:" for the interviewee's spoken answers and "INTERVIEWER:" for the agent's responses.
- Score each question based on how well the CANDIDATE's answer matches the ideal answer.
- Score 0: Question was skipped or "(Candidate skipped this question.)" appears.
- Score 1-2: CANDIDATE said "I don't know" or gave a completely wrong answer.
- Score 3-4: Vague or incomplete, missing most key concepts.
- Score 5-6: Partial answer covering some key points but missing important ones.
- Score 7-8: Good answer covering most key points from the ideal answer.
- Score 9-10: Excellent answer covering nearly all key points with clear explanation.
- The overall_score is the AVERAGE of per_question scores, rounded down.
- If no good answers were given, "strengths" should be empty [].
- Be honest but fair.

${langInstruction}

REFERENCE QUESTIONS AND IDEAL ANSWERS:
${askedDetails.join("\n\n")}

Generate feedback in this JSON format:
{
  "overall_score": <1-10>,
  "summary": "<2-3 sentence overall assessment>",
  "strengths": ["<strength 1>", "<strength 2>", ...],
  "improvements": ["<area 1>", "<area 2>", ...],
  "per_question": [
    {
      "question": "<question text>",
      "score": <1-10>,
      "feedback": "<specific feedback>"
    }
  ],
  "tips": ["<tip 1>", "<tip 2>", ...]
}

Return ONLY valid JSON, no markdown or extra text.`,
    },
    {
      role: "user",
      content: `Here is the full interview conversation:\n\n${history.map((m) => `${m.role === "user" ? "CANDIDATE" : "INTERVIEWER"}: ${m.content}`).join("\n")}`,
    },
  ];

  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages,
    temperature: 0.3,
    max_tokens: 1500,
  });

  const raw = completion.choices[0].message.content;
  try {
    const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { overall_score: 0, summary: raw, strengths: [], improvements: [], per_question: [], tips: [] };
  }
}

export { getInterviewerResponse, generateFeedback };
