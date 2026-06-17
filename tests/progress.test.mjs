import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../js/progress.js", import.meta.url), "utf8");

function createProgressApi(initialEntries = []) {
  const values = new Map(initialEntries);
  const localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
  const window = {
    dispatchEvent() {},
  };
  const context = vm.createContext({
    localStorage,
    window,
  });

  vm.runInContext(source, context);

  return {
    api: window.GameHubProgress,
    values,
  };
}

test("progress store falls back when saved value is not an object", () => {
  const { api } = createProgressApi([["game-hub-progress-v1", "null"]]);

  const progress = api.getGameProgress("snake");

  assert.equal(progress.plays, 0);
  assert.equal(progress.bestText, "暂无记录");
});

test("progress store falls back when games map is missing", () => {
  const { api, values } = createProgressApi([["game-hub-progress-v1", "{}"]]);

  api.recordLaunch("snake");

  const stored = JSON.parse(values.get("game-hub-progress-v1"));
  assert.equal(stored.games.snake.plays, 1);
});

test("progress store falls back when games map has invalid shape", () => {
  const { api, values } = createProgressApi([["game-hub-progress-v1", '{"games":[]}']]);

  assert.equal(api.recordBest("2048", 256), true);

  const stored = JSON.parse(values.get("game-hub-progress-v1"));
  assert.equal(stored.games["2048"].best, 256);
  assert.equal(values.get("game-hub-2048-best"), "256");
});
