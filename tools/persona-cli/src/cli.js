#!/usr/bin/env node

import { runCompile } from "./commands/compile.js";
import { runDoctor } from "./commands/doctor.js";
import { runExtract } from "./commands/extract.js";
import { runPromote } from "./commands/promote.js";
import { runRefine } from "./commands/refine.js";
import { runValidate } from "./commands/validate.js";
import { runVerify } from "./commands/verify.js";
import { loadEnvFile } from "./core/utils.js";

const COMMANDS = {
  extract: runExtract,
  refine: runRefine,
  verify: runVerify,
  validate: runValidate,
  promote: runPromote,
  compile: runCompile,
  doctor: runDoctor
};

async function main() {
  await loadEnvFile(process.cwd());
  const parsed = parseArguments(process.argv.slice(2));
  const { command, args, flags } = parsed;

  if (flags.help || !command) {
    printHelp();
    process.exitCode = flags.help ? 0 : 1;
    return;
  }

  const commandHandler = COMMANDS[command];
  if (!commandHandler) {
    console.error(`Unknown command: ${command}`);
    printHelp();
    process.exitCode = 1;
    return;
  }

  try {
    const result = await commandHandler({
      args,
      flags,
      cwd: process.cwd()
    });
    renderResult(result, Boolean(flags.json));
    process.exitCode = result.ok ? 0 : 10;
  } catch (error) {
    renderResult(
      {
        ok: false,
        summary: error.message,
        details: [],
        warnings: [],
        data: {}
      },
      Boolean(flags.json)
    );
    process.exitCode = inferExitCode(error.message);
  }
}

function parseArguments(argv) {
  const args = [];
  const flags = {};

  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];

    if (!item.startsWith("--")) {
      args.push(item);
      continue;
    }

    const key = item.slice(2);
    const nextItem = argv[index + 1];
    if (!nextItem || nextItem.startsWith("--")) {
      flags[key] = true;
      continue;
    }

    flags[key] = nextItem;
    index += 1;
  }

  return {
    command: args.shift(),
    args,
    flags
  };
}

function renderResult(result, asJson) {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  const stream = result.ok ? process.stdout : process.stderr;
  stream.write(`${result.ok ? "OK" : "ERROR"}: ${result.summary}\n`);

  for (const warning of result.warnings ?? []) {
    stream.write(`WARN: ${warning}\n`);
  }

  for (const detail of result.details ?? []) {
    stream.write(`- ${detail}\n`);
  }
}

function inferExitCode(message) {
  if (/not compilable|needs/.test(message)) {
    return 40;
  }
  if (/provider|api key|search failed/i.test(message)) {
    return 30;
  }
  return 20;
}

function printHelp() {
  process.stdout.write(
    [
      "persona CLI",
      "",
      "Commands:",
      "  extract <name> [--strategy auto|model-first|search-first|hybrid] [--synthesis auto|template|heuristic|llm] [--subject-type auto|public-figure|private-person|fictional] [--provider tavily] [--llm-provider openai-compatible] [--llm-model <model>] [--compile] [--json]",
      "  refine <persona> [--asset default|all|values_and_tradeoffs,logic_patterns] [--synthesis auto|heuristic|llm] [--from-verification] [--claim-status weakly_supported,unsupported] [--llm-provider openai-compatible] [--llm-model <model>] [--json]",
      "  verify <persona> [--asset default|all|values_and_tradeoffs,logic_patterns] [--json]",
      "  validate <persona> [--json]",
      "  promote <persona> [--json]",
      "  compile <persona> --mode <advisory|creative|critic> --task <text> [--force] [--json]",
      "  doctor <persona> [--fix] [--json]",
      ""
    ].join("\n")
  );
}

await main();
