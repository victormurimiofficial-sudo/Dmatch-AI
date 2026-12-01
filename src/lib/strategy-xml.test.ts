import { describe, expect, it } from "vitest";
import { validateBlocklyWorkspace } from "./strategy-xml";

const DERIV_WORKSPACE = `<?xml version="1.0" encoding="UTF-8"?>
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables><variable id="digit">target_digit</variable></variables>
  <block type="trade" id="trade-root" x="12" y="20">
    <mutation mode="demo" />
    <field name="MARKET">R_100</field>
    <statement name="SUBMARKET">
      <block type="trade_definition_market" id="market" />
    </statement>
    <next><block type="purchase" id="purchase" /></next>
  </block>
</xml>`;

describe("Blockly XML workspace checks", () => {
  it("accepts a well-formed DBot-shaped workspace with variables, attributes and nested blocks", () => {
    expect(validateBlocklyWorkspace(DERIV_WORKSPACE)).toEqual({ valid: true });
  });

  it.each([
    ["truncated tags", "<xml><block type=\"trade\"></xml>"],
    ["wrong root", "<notxml><block type=\"trade\" /></notxml>"],
    ["multiple document roots", "<xml><block type=\"trade\" /></xml><xml />"],
    ["markup-looking text inside a comment", "<!-- <xml><block /></xml> -->"],
    ["empty workspace", "<xml />"],
    ["variables without a bot block", "<xml><variables><variable>digit</variable></variables></xml>"],
    ["DTD declaration", "<!DOCTYPE xml [<!ENTITY x \"x\">]><xml><block type=\"trade\" /></xml>"],
    ["custom entity declaration", "<!ENTITY x \"x\"><xml><block type=\"trade\" /></xml>"],
  ])("rejects %s", (_label, xml) => {
    expect(validateBlocklyWorkspace(xml).valid).toBe(false);
  });

  it("rejects non-string input and documents over the configured limit", () => {
    expect(validateBlocklyWorkspace(null).valid).toBe(false);
    expect(validateBlocklyWorkspace(DERIV_WORKSPACE, 20).valid).toBe(false);
  });

  it("only claims syntactic workspace shape, not that an unfamiliar block is DBot-supported", () => {
    const unfamiliar = "<xml><block type=\"not_verified_by_dbot\" /></xml>";
    expect(validateBlocklyWorkspace(unfamiliar)).toEqual({ valid: true });
  });
});
