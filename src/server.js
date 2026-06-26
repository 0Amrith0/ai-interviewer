import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import Groq from "groq-sdk";
import { loadQuestions, getAllQuestions, getQuestionById } from "./retriever.js";
import { getInterviewerResponse, generateFeedback } from "./interviewer.js";
import { textToSpeech, cleanupFile } from "./tts.js";

const app = express();
const PORT = 3030;

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const upload = multer({ dest: "temp/" });
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const sessions = new Map();

loadQuestions();

app.get("/api/config", (req, res) => {
  const questions = getAllQuestions();
  res.json({
    totalQuestions: questions.length,
    languages: ["en", "hi", "de"],
    domain: "Software Engineer Screening",
  });
});

app.post("/api/session/start", (req, res) => {
  const { language = "en" } = req.body;
  const sessionId = Date.now().toString(36) + Math.random().toString(36).slice(2);

  const questions = getAllQuestions();
  const questionOrder = questions.map((q) => q.id);
  // Shuffle
  for (let i = questionOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questionOrder[i], questionOrder[j]] = [questionOrder[j], questionOrder[i]];
  }

  sessions.set(sessionId, {
    language,
    history: [],
    questionOrder,
    currentIndex: 0,
    questionsAsked: [],
    followUpCount: 0,
    startTime: Date.now(),
  });

  res.json({ sessionId, language, totalQuestions: questions.length });
});

app.post("/api/transcribe", upload.single("audio"), async (req, res) => {
  const audioPath = req.file?.path;
  if (!audioPath) return res.status(400).json({ error: "No audio file" });

  const webmPath = audioPath + ".webm";
  fs.renameSync(audioPath, webmPath);

  try {
    const transcription = await groq.audio.transcriptions.create({
      file: fs.createReadStream(webmPath),
      model: "whisper-large-v3",
      language: req.body.language || "en",
    });

    cleanupFile(webmPath);
    res.json({ text: transcription.text });
  } catch (err) {
    console.error("[STT] Error:", err.message);
    cleanupFile(webmPath);
    res.status(500).json({ error: "Transcription failed: " + err.message });
  }
});

app.post("/api/interview/respond", async (req, res) => {
  const { sessionId, userText } = req.body;
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  session.history.push({ role: "user", content: userText });

  const currentQId = session.questionOrder[session.currentIndex];

  if (!session.questionsAsked.includes(currentQId)) {
    session.questionsAsked.push(currentQId);
  }

  try {
    const response = await getInterviewerResponse(
      session.history,
      currentQId,
      session.language
    );

    session.history.push({ role: "assistant", content: response });
    session.followUpCount++;

    const moveToNext = session.followUpCount >= 2;

    if (moveToNext) {
      session.currentIndex++;
      session.followUpCount = 0;
    }

    const done = session.currentIndex >= session.questionOrder.length;

    res.json({
      text: response.replace("INTERVIEW_COMPLETE", "").trim(),
      done,
      moveToNext: moveToNext && !done,
      questionsAsked: session.questionsAsked.length,
      totalQuestions: session.questionOrder.length,
    });
  } catch (err) {
    res.status(500).json({ error: "LLM error: " + err.message });
  }
});

app.post("/api/interview/start-question", async (req, res) => {
  const { sessionId } = req.body;
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  const currentQId = session.questionOrder[session.currentIndex];
  const currentQuestion = getQuestionById(currentQId);

  if (!currentQuestion) {
    return res.json({ done: true, text: "All questions have been covered." });
  }

  if (!session.questionsAsked.includes(currentQId)) {
    session.questionsAsked.push(currentQId);
  }

  const introPrompt =
    session.history.length === 0
      ? `Start the interview. Greet the candidate briefly, then ask this first question: "${currentQuestion.question}"`
      : `Ask the next interview question: "${currentQuestion.question}"`;

  session.history.push({ role: "user", content: introPrompt });

  try {
    const response = await getInterviewerResponse(
      session.history,
      currentQId,
      session.language
    );

    session.history.pop();
    session.history.push({ role: "assistant", content: response });

    res.json({
      text: response,
      questionNumber: session.questionsAsked.length,
      totalQuestions: session.questionOrder.length,
    });
  } catch (err) {
    res.status(500).json({ error: "LLM error: " + err.message });
  }
});

app.post("/api/interview/skip", async (req, res) => {
  const { sessionId } = req.body;
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  session.history.push({
    role: "assistant",
    content: "(Candidate skipped this question.)",
  });

  session.currentIndex++;
  session.followUpCount = 0;

  const done = session.currentIndex >= session.questionOrder.length;
  if (done) {
    return res.json({ done: true, questionsAsked: session.questionsAsked.length, totalQuestions: session.questionOrder.length });
  }

  const nextQId = session.questionOrder[session.currentIndex];
  const nextQuestion = getQuestionById(nextQId);

  if (!session.questionsAsked.includes(nextQId)) {
    session.questionsAsked.push(nextQId);
  }

  try {
    const response = await getInterviewerResponse(
      [
        ...session.history,
        { role: "user", content: `Ask the next interview question: "${nextQuestion.question}"` },
      ],
      nextQId,
      session.language
    );

    session.history.push({ role: "assistant", content: response });

    res.json({
      text: response,
      done: false,
      questionsAsked: session.questionsAsked.length,
      totalQuestions: session.questionOrder.length,
    });
  } catch (err) {
    res.status(500).json({ error: "LLM error: " + err.message });
  }
});

app.post("/api/interview/feedback", async (req, res) => {
  const { sessionId } = req.body;
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  try {
    const feedback = await generateFeedback(
      session.history,
      session.questionsAsked,
      session.language
    );

    feedback.duration = Math.round((Date.now() - session.startTime) / 1000);
    feedback.questionsAnswered = session.questionsAsked.length;

    res.json(feedback);
  } catch (err) {
    res.status(500).json({ error: "Feedback generation failed: " + err.message });
  }
});

app.post("/api/tts", async (req, res) => {
  const { text, language = "en" } = req.body;
  if (!text) return res.status(400).json({ error: "No text provided" });

  try {
    const audioPath = await textToSpeech(text, language);
    res.sendFile(path.resolve(audioPath), () => {
      cleanupFile(audioPath);
    });
  } catch (err) {
    res.status(500).json({ error: "TTS failed: " + err.message });
  }
});

const server = http.createServer(app);
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
