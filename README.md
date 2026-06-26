# Voice Interview Agent
A voice-based mock interview practice agent that conducts realistic software engineering interviews. The agent listens to your spoken answers (STT), evaluates them against a reference Q&A set, responds like a real interviewer with follow-ups and guidance (LLM), and speaks its responses back (TTS). At the end, it produces structured feedback with per-question scoring.

## Features
- **Voice I/O** — Real speech-to-text (Groq Whisper) and text-to-speech (Microsoft Edge Neural TTS)
- **Grounded evaluation** — Answers are evaluated against a reference Q&A dataset with ideal answers
- **Adaptive interviewer** — Asks follow-ups on weak answers, guides on wrong answers, acknowledges strong answers
- **Multi-language** — Configurable in English, Hindi, and German
- **Structured feedback** — Per-question scores (0-10), strengths, areas to improve, and tips
- **Easy to update** — Add/edit questions by editing a JSON file, no code changes needed
- **Skip questions** — Skip any question during the interview

## Tech Stack
| Component | Technology | Purpose |
|-----------|-----------|---------|
| Runtime | Node.js + Express | Server and API |
| STT | Groq Whisper Large v3 | Speech-to-text transcription |
| LLM | Groq Llama 3.3 70B | Interviewer logic and feedback generation |
| TTS | Microsoft Edge TTS | Text-to-speech synthesis |
| Frontend | Vanilla HTML/CSS/JS | UI with MediaRecorder API for mic input |
| Q&A Store | JSON file | Reference questions and ideal answers |

## Prerequisites
- **Node.js** v18 or higher
- **Python 3** with pip (for Edge TTS)
- **Groq API key** (free at [groq.com](https://groq.com))

## Setup
1. **Clone the repository**
```
git clone https://github.com/0Amrith0/VoiceInterviewAgent.git
```

2. **Install Node dependencies**
```
npm install
```

3. **Install Edge TTS (Python)**
```
pip install edge-tts
```

4. **Configure environment**
```
 .env
```
Edit `.env` and add your Groq API key:
```
GROQ_API_KEY=your_groq_api_key_here
```

5. **Start the server**
```
npm start
```

6. **Open in browser**
```
http://localhost:3030
```

## Usage
1. Select your interview language (English, Hindi, or German)
2. Click **Start Interview**
3. The interviewer will greet you and ask the first question (with audio)
4. Click the **mic button** to record your answer, click again to stop
5. The interviewer will evaluate and respond — follow-up or next question
6. Use **Skip → Next Question** to skip any question
7. Click **End Interview** to get your structured feedback and scores

## Project Structure

```
VoiceInterviewAgent/
├── data/
│   └── questions.json        # Reference Q&A dataset (10 SDE questions)
├── public/
│   └── index.html            # Frontend UI
├── src/
│   ├── server.js             # Express API server and session management
│   ├── interviewer.js        # LLM prompting — interviewer + feedback
│   ├── retriever.js          # Loads and retrieves Q&A by ID
│   └── tts.js                # Text-to-speech via Edge TTS
├── .env.example              # Environment template
├── .gitignore
├── package.json
└── ARCHITECTURE.md           # Architecture note (design decisions)
```

## Adding/Editing Questions

Edit `data/questions.json`. Each question has this structure:

```json
{
  "id": 11,
  "question": "Your question here?",
  "ideal_answer": "What a strong answer should cover...",
  "category": "topic_category",
  "follow_ups": [
    "A follow-up to probe deeper?",
    "Another angle to explore?"
  ]
}
```

No code changes required — restart the server and the new questions are live.

## API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /api/config | Get interview configuration |
| POST | /api/session/start | Start a new interview session |
| POST | /api/transcribe | Transcribe audio via Whisper |
| POST | /api/interview/start-question | Get the next interview question |
| POST | /api/interview/respond | Submit an answer and get response |
| POST | /api/interview/skip | Skip current question |
| POST | /api/interview/feedback | Generate end-of-interview feedback |
| POST | /api/tts | Convert text to speech audio |