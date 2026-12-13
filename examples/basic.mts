import { Paatam, VoicePipeline } from "../src/index.ts";
import { echoProvider } from "../src/providers/echo.ts";

const paatam = new Paatam({
  config: {
    defaultProvider: "demo",
    providers: { demo: { source: "paatam/echo" } }
  }
});
paatam.register(echoProvider);

const pipeline = new VoicePipeline({
  paatam,
  speechToText: { async listen() { return "Build anything by talking"; } },
  textToSpeech: { async speak(text) { console.log(`Speaker: ${text}`); } }
});

console.log(await pipeline.runOnce());
