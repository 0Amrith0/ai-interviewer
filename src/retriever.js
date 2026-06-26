import fs from "fs";
import path from "path";

let questionsData = null;

function loadQuestions(language = "en") {
  const filePath = path.join(process.cwd(), "data", `questions.json`);
  const raw = fs.readFileSync(filePath, "utf-8");
  questionsData = JSON.parse(raw);
  return questionsData;
}

function getAllQuestions(language = "en") {
  if (!questionsData) loadQuestions(language);
  return questionsData.questions;
}

function getQuestionById(id) {
  if (!questionsData) loadQuestions();
  return questionsData.questions.find((q) => q.id === id);
}

function findRelevantQuestion(userText, currentQuestionId) {
  if (currentQuestionId) {
    return getQuestionById(currentQuestionId);
  }
  if (!questionsData) loadQuestions();

  const lower = userText.toLowerCase();
  let bestMatch = null;
  let bestScore = 0;

  for (const q of questionsData.questions) {
    const questionWords = q.question.toLowerCase().split(/\s+/);
    const answerWords = q.ideal_answer.toLowerCase().split(/\s+/);
    const allWords = [...questionWords, ...answerWords];

    let score = 0;
    for (const word of allWords) {
      if (word.length > 3 && lower.includes(word)) {
        score++;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = q;
    }
  }

  return bestMatch;
}

export { loadQuestions, getAllQuestions, getQuestionById, findRelevantQuestion };
