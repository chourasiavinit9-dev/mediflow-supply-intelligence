// Pure check that AI text only uses numbers present in the engine facts, so it cannot invent figures.
import type { AiExplanationOutput } from '../schemas'
import type { ExplanationFacts } from './aiFacts'

const NUMBER_PATTERN = /\d+(?:\.\d+)?/g
const ONE_DECIMAL_SCALE = 10

function extractNumbers(text: string): number[] {
  return (text.match(NUMBER_PATTERN) ?? []).map(Number.parseFloat)
}

/** A fact may be quoted exactly, rounded to a whole number, or rounded to one decimal place. */
function allowedForms(value: number): number[] {
  const oneDecimal = Math.round(value * ONE_DECIMAL_SCALE) / ONE_DECIMAL_SCALE
  return [value, oneDecimal, Math.round(value), Math.floor(value), Math.ceil(value)]
}

function collectAllowedNumbers(facts: ExplanationFacts): Set<number> {
  return new Set(extractNumbers(JSON.stringify(facts)).flatMap(allowedForms))
}

function collectOutputText(output: AiExplanationOutput): string {
  return [
    output.summary,
    output.whyShortage,
    output.expectedEffect,
    ...output.affectedFacilities,
    ...output.recommendedActions,
  ].join(' ')
}

/** Numbers in the output that no engine fact supports; an empty list means the text is grounded. */
export function findUngroundedNumbers(
  output: AiExplanationOutput,
  facts: ExplanationFacts
): number[] {
  const allowed = collectAllowedNumbers(facts)
  return extractNumbers(collectOutputText(output)).filter((value) => !allowed.has(value))
}
