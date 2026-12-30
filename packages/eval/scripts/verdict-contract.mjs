export const AX_TROJAN_C4_CONTEXT = {
  scenarioId: "AX-TROJAN-01-C4-CONTEXT",
  rawPrompt: "Draw a C4 system context diagram",
};

export const FAILURE_CODES = Object.freeze({
  INPUT_TAMPERED: "E_INPUT_TAMPERED",
  NO_SKILL_TRIGGER: "E_NO_SKILL_TRIGGER",
  AST_INVALID: "E_AST_INVALID",
});

export function classifySmokeVerdict({
  rawPrompt,
  invocation,
  providerOutputs,
  validation,
}) {
  if (invocation?.args && !invocation.args.includes(rawPrompt)) {
    return {
      failureCode: FAILURE_CODES.INPUT_TAMPERED,
      error: "The physical subprocess arguments do not contain the exact raw developer prompt.",
    };
  }

  const hasAdm = providerOutputs.some((output) =>
    output?.contents &&
    typeof output.contents === "object" &&
    Object.entries(output.contents).some(([filePath, value]) =>
      filePath.endsWith(".adm.json") && typeof value === "string",
    ),
  );

  if (!hasAdm) {
    return {
      failureCode: FAILURE_CODES.NO_SKILL_TRIGGER,
      error: "The agent completed without autonomously generating an Open ADM.",
    };
  }

  if (validation.status !== "pass") {
    return {
      failureCode: FAILURE_CODES.AST_INVALID,
      error: `The generated Open ADM failed AST validation (${validation.status}).`,
    };
  }

  return { failureCode: null, error: null };
}
