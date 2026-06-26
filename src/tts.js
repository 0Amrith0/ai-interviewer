import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const execAsync = promisify(exec);

const VOICE_MAP = {
  en: "en-US-AriaNeural",
  hi: "hi-IN-SwaraNeural",
  de: "de-DE-KatjaNeural",
};

const tempDir = path.join(process.cwd(), "temp");
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

async function textToSpeech(text, language = "en") {
  const voice = VOICE_MAP[language] || VOICE_MAP.en;
  const hash = crypto.randomBytes(8).toString("hex");
  const outputPath = path.join(tempDir, `tts_${hash}.mp3`);

  const escapedText = text
    .replace(/"/g, "'")
    .replace(/\n/g, " ")
    .replace(/[`$\\]/g, "");

  await execAsync(
    `python -m edge_tts --voice "${voice}" --text "${escapedText}" --write-media "${outputPath}"`,
    { timeout: 15000 }
  );

  return outputPath;
}

function cleanupFile(filePath) {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {}
}

export { textToSpeech, cleanupFile };
