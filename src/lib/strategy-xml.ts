import { XMLParser, XMLValidator } from "fast-xml-parser";

export const MAX_STRATEGY_XML_CHARS = 1_000_000;

export type BlocklyXmlValidation = { valid: true } | { valid: false; reason: string };

const parser = new XMLParser({
  ignoreDeclaration: true,
  ignoreAttributes: false,
  allowBooleanAttributes: false,
  processEntities: false,
  parseTagValue: false,
  trimValues: false,
});

/**
 * Checks XML well-formedness and the minimum Blockly workspace shape used by
 * the studio. This deliberately does NOT assert that block types are known to
 * Deriv DBot, that connections are semantically correct, or that a strategy is safe.
 */
export function validateBlocklyWorkspace(
  xml: unknown,
  maxChars = MAX_STRATEGY_XML_CHARS,
): BlocklyXmlValidation {
  if (typeof xml !== "string" || xml.trim().length === 0) {
    return { valid: false, reason: "Provide a non-empty Blockly XML document." };
  }
  if (xml.length > maxChars) {
    return { valid: false, reason: "The Blockly XML document exceeds the size limit." };
  }
  // Do not permit DTD/entity declarations; the studio does not need them and
  // accepting custom entities adds parser ambiguity without a DBot use-case.
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    return { valid: false, reason: "DTD and custom entity declarations are not supported." };
  }

  const syntax = XMLValidator.validate(xml, { allowBooleanAttributes: false });
  if (syntax !== true) {
    return { valid: false, reason: "The document is not well-formed XML." };
  }

  let document: unknown;
  try {
    document = parser.parse(xml);
  } catch {
    return { valid: false, reason: "The XML workspace could not be parsed." };
  }

  if (!document || typeof document !== "object" || Array.isArray(document)) {
    return { valid: false, reason: "The document must have one <xml> workspace root." };
  }
  const root = document as Record<string, unknown>;
  if (Object.keys(root).length !== 1 || !Object.prototype.hasOwnProperty.call(root, "xml")) {
    return { valid: false, reason: "The document must have one <xml> workspace root." };
  }

  const workspace = root.xml;
  if (!workspace || typeof workspace !== "object" || Array.isArray(workspace)) {
    return { valid: false, reason: "The <xml> root must contain a Blockly workspace." };
  }
  const hasTopLevelBlock = Object.prototype.hasOwnProperty.call(workspace, "block");
  if (!hasTopLevelBlock) {
    return { valid: false, reason: "The Blockly workspace must contain a top-level <block>." };
  }

  return { valid: true };
}
