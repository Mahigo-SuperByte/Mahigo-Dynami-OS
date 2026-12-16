import test from 'node:test';
import assert from 'node:assert/strict';
import {getAutosuggestion, runWasmBenchmark, tokenizeZshInput, OH_MY_ZSH_THEMES} from './wasm-zsh-engine';

test('WebAssembly Zsh benchmark executes compiled WASM fib module accurately', async () => {
  const res = await runWasmBenchmark(10);
  assert.equal(res.value, 55);
  assert.ok(res.ms >= 0);
});

test('Oh My Zsh autosuggestion and syntax highlighting recognize valid commands', () => {
  assert.equal(tokenizeZshInput('wasm-bench 30').validCmd, true);
  assert.equal(tokenizeZshInput('./mahigo_diag.zsh').validCmd, true);
  assert.equal(tokenizeZshInput('notacommandxyz').validCmd, false);
  assert.equal(getAutosuggestion('omz th', [], []), 'eme agnoster');
  assert.ok(OH_MY_ZSH_THEMES.length >= 6);
});
