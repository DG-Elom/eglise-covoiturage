import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GEMINI_FLASH_LITE_MODEL,
  DEFAULT_GEMINI_SMS_MODEL,
  geminiUserError,
  resolveGeminiFlashLiteModel,
  resolveGeminiSmsModel,
  smsGenerationUserError,
} from "@/lib/ai/gemini-models";

describe("resolveGeminiFlashLiteModel", () => {
  const previousFlash = process.env.GEMINI_FLASH_LITE_MODEL;
  const previousSms = process.env.GEMINI_SMS_MODEL;

  afterEach(() => {
    if (previousFlash === undefined) {
      delete process.env.GEMINI_FLASH_LITE_MODEL;
    } else {
      process.env.GEMINI_FLASH_LITE_MODEL = previousFlash;
    }
    if (previousSms === undefined) {
      delete process.env.GEMINI_SMS_MODEL;
    } else {
      process.env.GEMINI_SMS_MODEL = previousSms;
    }
  });

  it("utilise le modèle GA gemini-3.1-flash-lite par défaut", () => {
    delete process.env.GEMINI_FLASH_LITE_MODEL;
    delete process.env.GEMINI_SMS_MODEL;
    expect(DEFAULT_GEMINI_FLASH_LITE_MODEL).toBe("gemini-3.1-flash-lite");
    expect(DEFAULT_GEMINI_SMS_MODEL).toBe("gemini-3.1-flash-lite");
    expect(resolveGeminiFlashLiteModel()).toBe("gemini-3.1-flash-lite");
    expect(resolveGeminiSmsModel()).toBe("gemini-3.1-flash-lite");
  });

  it("honore GEMINI_FLASH_LITE_MODEL en priorité", () => {
    process.env.GEMINI_FLASH_LITE_MODEL = "gemini-3.5-flash-lite";
    process.env.GEMINI_SMS_MODEL = "gemini-ignored";
    expect(resolveGeminiFlashLiteModel()).toBe("gemini-3.5-flash-lite");
  });

  it("honore GEMINI_SMS_MODEL s'il est le seul défini", () => {
    delete process.env.GEMINI_FLASH_LITE_MODEL;
    process.env.GEMINI_SMS_MODEL = "gemini-3.5-flash-lite";
    expect(resolveGeminiFlashLiteModel()).toBe("gemini-3.5-flash-lite");
    expect(resolveGeminiSmsModel()).toBe("gemini-3.5-flash-lite");
  });

  it("ignore une valeur vide et revient au défaut", () => {
    process.env.GEMINI_FLASH_LITE_MODEL = "   ";
    process.env.GEMINI_SMS_MODEL = "   ";
    expect(resolveGeminiFlashLiteModel()).toBe("gemini-3.1-flash-lite");
  });
});

describe("geminiUserError", () => {
  it("traduit les erreurs fournisseur en messages clairs", () => {
    expect(geminiUserError(new Error("GEMINI_API_KEY manquant"))).toMatch(/clé API manquante/i);
    expect(geminiUserError(new Error("API_KEY_INVALID"))).toMatch(/invalide ou expirée/i);
    expect(geminiUserError(new Error("models/gemini-3.1-flash-lite-preview is not found"))).toMatch(
      /n'est plus disponible/i,
    );
    expect(geminiUserError(new Error("RESOURCE_EXHAUSTED: quota"))).toMatch(/Quota IA atteint/i);
    expect(geminiUserError(new Error("deadline exceeded / timeout"))).toMatch(/trop de temps/i);
    expect(geminiUserError(new Error("Réponse Gemini vide"))).toMatch(/n'a pas renvoyé de texte/i);
    expect(geminiUserError(new Error("boom inexplicable"))).toMatch(/rédige le texte à la main/i);
    expect(smsGenerationUserError(new Error("boom inexplicable"))).toMatch(/rédige le message à la main/i);
  });
});
