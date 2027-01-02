import { BasicSoundBank, BasicPreset, BasicInstrument, EmptySample, GeneratorTypes } from "spessasynth_core";
import { zipSync, strToU8 } from "fflate";
import { RATE, type Recipe } from "../../sound/recipe";
import { wav } from "../../sound/render";

// A single zone covers the keyboard, with the original take at MIDI 60.
export async function sf2(recipe: Recipe, data: Float32Array) {
  const bank = new BasicSoundBank();
  const preset = new BasicPreset(bank);
  const instrument = new BasicInstrument();
  const sample = new EmptySample();
  const name =
    recipe.name
      .normalize("NFKD")
      .replace(/[^ -~]/g, "")
      .slice(0, 19) || "Museeka";
  preset.name = instrument.name = sample.name = name;
  sample.setAudioData(data.slice(), RATE);
  sample.originalKey = 60;
  sample.loopStart = 0;
  sample.loopEnd = data.length;
  const zone = instrument.createZone(sample);
  zone.setGenerator(GeneratorTypes.releaseVolEnv, -4800);
  if (recipe.mode === "loop") zone.setGenerator(GeneratorTypes.sampleModes, 1);
  preset.createZone(instrument);
  bank.presets.push(preset);
  bank.instruments.push(instrument);
  bank.samples.push(sample);
  return new Blob([bank.writeSF2()], { type: "application/octet-stream" });
}

export async function sfz(recipe: Recipe, data: Float32Array) {
  const loop =
    recipe.mode === "loop"
      ? "loop_continuous loop_start=0 loop_end=" + (data.length - 1)
      : recipe.mode === "shot"
        ? "one_shot"
        : "no_loop";
  const region = "<region> sample=take.wav lokey=0 hikey=127 pitch_keycenter=60 ampeg_release=0.06 loop_mode=" + loop + "\n";
  const zip = zipSync({ "sound.sfz": strToU8(region), "take.wav": new Uint8Array(await wav(data).arrayBuffer()) }, { level: 0 });
  return new Blob([new Uint8Array(zip)], { type: "application/zip" });
}
