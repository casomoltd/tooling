#!/usr/bin/env node
import {strict as assert} from "node:assert";
import {escapeRegExp} from "./regexp.mjs";

assert.ok(new RegExp(escapeRegExp("a.b(c)")).test("xa.b(c)y"));
assert.ok(!new RegExp(escapeRegExp("a.b")).test("axb"));
const SYNTAX = String.raw`[x]{1}|\^$*+?`;
assert.ok(new RegExp(`^${escapeRegExp(SYNTAX)}$`).test(SYNTAX));
console.log("regexp: ok");
