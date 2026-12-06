import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GEMINI_SMS_MODEL,
  resolveGeminiSmsModel,
  smsGenerationUserError,
} from "@/lib/ai/sms-generation";

describe("resolveGeminiSmsModel", () => {
  const previous = process.env.GEMINI_SMS_MODEL;

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.GEMINI_SMS_MODEL;
    } else {
      process.env.GEMINI_SMS_MODEL = previous;
    }
  });

  it("utilise le modèle GA gemini-3.1-flash-lite par défaut", () => {
    delete process.env.GEMINI_SMS_MODEL;
    expect(DEFAULT_GEMINI_SMS_MODEL).toBe("gemini-3.1-flash-lite");
    expect(resolveGeminiSmsModel()).toBe("gemini-3.1-flash-lite");
  });

  it("honore GEMINI_SMS_MODEL s'il est défini", () => {
    process.env.GEMINI_SMS_MODEL = "gemini-3.5-flash-lite";
    expect(resolveGeminiSmsModel()).toBe("gemini-3.5-flash-lite");
  });

  it("ignore une valeur vide et revient au défaut", () => {
    process.env.GEMINI_SMS_MODEL = "   ";
    expect(resolveGeminiSmsModel()).toBe("gemini-3.1-flash-lite");
  });
});

describe("smsGenerationUserError", () => {
  it("traduit les erreurs fournisseur en messages admin clairs", () => {
    expect(smsGenerationUserError(new Error("GEMINI_API_KEY manquant"))).toMatch(/clé API manquante/i);
    expect(smsGenerationUserError(new Error("API_KEY_INVALID"))).toMatch(/invalide ou expirée/i);
    expect(smsGenerationUserError(new Error("models/gemini-3.1-flash-lite-preview is not found"))).toMatch(
      /n'est plus disponible/i,
    );
    expect(smsGenerationUserError(new Error("RESOURCE_EXHAUSTED: quota"))).toMatch(/Quota IA atteint/i);
    expect(smsGenerationUserError(new Error("deadline exceeded / timeout"))).toMatch(/trop de temps/i);
    expect(smsGenerationUserError(new Error("Reponse IA vide"))).toMatch(/n'a pas renvoyé de texte/i);
    expect(smsGenerationUserError(new Error("boom inexplicable"))).toMatch(/rédige le message à la main/i);
  });
});
