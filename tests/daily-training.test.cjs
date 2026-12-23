"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { fixture } = require("./helpers/fixture.cjs");
const { session } = require("./helpers/session.cjs");
const plain = value => JSON.parse(JSON.stringify(value));
const ids = routine => Array.from(routine.steps, step => step.taskId);
const own = (routineTasks, extra = {}) => ({ routineCustom: true, routineTasks, ...extra });

function finish(f, index) {
  const routine = f.C.Routine.current(), step = routine.steps[index];
  const summary = session(f, { id: `${step.taskId}-${index}`, taskId: step.taskId, params: { ...step.params },
    routineId: routine.id, routineStep: index });
  const next = f.C.Routine.withSession(summary);
  f.C.Storage.appendSession(summary, [], { routine: next });
}

test("people who never choose exercises keep the balanced mix, also with profiles saved before the choice existed", () => {
  const source = fixture(), root = source.C.Storage.snapshot();
  for (const key of ["routineCustom", "routineTasks", "routineRotate"]) delete root.settings[key];
  const f = fixture({ data: root }), settings = f.C.Storage.getSettings();
  assert.equal(settings.routineCustom, false);
  assert.deepEqual(plain(settings.routineTasks), []);
  assert.equal(settings.routineRotate, false);
  assert.deepEqual(ids(f.C.Routine.plan()), ids(f.C.Routine.build(10)));
  assert.equal(f.C.Routine.plan().custom, undefined);
  assert.equal(f.C.Storage.snapshot().schemaVersion, 1);
});

test("an own selection is planned completely, in its order, every day", () => {
  const f = fixture(), chosen = ["tower-london", "dual-nback", "pvt-b", "stroop-squared"];
  f.C.Storage.setSettings(own(chosen));
  const today = f.C.Routine.start();
  assert.deepEqual(ids(today), chosen);
  assert.equal(today.custom, true);
  assert.equal(today.minutes, today.steps.reduce((sum, step) => sum + Math.ceil(step.estimatedMinutes), 0));
  f.setTime(86400000);
  assert.equal(f.C.Routine.current(), null);
  assert.deepEqual(ids(f.C.Routine.plan()), chosen, "The next day starts with the same exercises");
  const restored = fixture({ data: f.storage.get("cortex.v1") });
  assert.deepEqual(plain(restored.C.Storage.getSettings().routineTasks), chosen);
  assert.deepEqual(ids(restored.C.Routine.current()), chosen, "A longer personal plan survives a reload");
});

test("every timed exercise can be part of a daily training and the journal cannot", () => {
  const f = fixture(), all = Array.from(f.C.Tasks, task => task.id), timed = all.filter(id => id !== "forecasting");
  f.C.Storage.setSettings(own([...all, "an-exercise-from-a-newer-version"]));
  const routine = f.C.Routine.start();
  assert.equal(timed.length, 25);
  assert.deepEqual(ids(routine), timed);
  assert.ok(routine.steps.every(step => f.C.parameterError(f.C.Tasks.find(task => task.id === step.taskId), step.params) === null));
  assert.deepEqual(ids(fixture({ data: f.storage.get("cortex.v1") }).C.Routine.current()), timed);
});

test("switching back to the balanced mix keeps the saved selection for later", () => {
  const f = fixture();
  f.C.Storage.setSettings(own(["corsi", "ufov"]));
  f.C.Storage.setSettings({ routineCustom: false });
  assert.deepEqual(ids(f.C.Routine.plan()), ids(f.C.Routine.build(10)));
  assert.deepEqual(plain(f.C.Storage.getSettings().routineTasks), ["corsi", "ufov"]);
  f.C.Storage.setSettings({ routineCustom: true });
  assert.deepEqual(ids(f.C.Routine.plan()), ["corsi", "ufov"]);
});

test("taking turns respects the time budget and reaches every chosen exercise, also after missed days", () => {
  const f = fixture(), chosen = ["matrix-reasoning", "dual-nback", "digit-span", "ufov", "sternberg", "corsi", "stop-signal"];
  f.C.Storage.setSettings(own(chosen, { routineRotate: true, routineMinutes: 10 }));
  const seen = new Set();
  let day = 0;
  for (; day < 12 && seen.size < chosen.length; day++) {
    // Practice happens on every second day only.
    f.setTime(day * 2 * 86400000);
    const routine = f.C.Routine.start();
    assert.ok(routine.steps.length >= 1);
    const longest = Math.ceil(routine.steps[0].estimatedMinutes);
    assert.ok(routine.minutes <= Math.max(10, longest), `Day ${day}: ${routine.minutes} minutes`);
    assert.equal(new Set(ids(routine)).size, routine.steps.length);
    const open = chosen.filter(id => !seen.has(id));
    assert.ok(open.includes(routine.steps[0].taskId), "An exercise that was never done comes first");
    routine.steps.forEach((step, index) => {
      const summary = session(f, { id: `${day}-${index}`, taskId: step.taskId, params: { ...step.params },
        routineId: routine.id, routineStep: index });
      f.C.Storage.appendSession(summary, [], { routine: f.C.Routine.withSession(summary) });
      seen.add(step.taskId);
    });
    assert.ok(f.C.Routine.isDone(f.C.Routine.current()));
  }
  assert.equal(seen.size, chosen.length, "No chosen exercise is left out");
  assert.ok(day <= chosen.length);
});

test("a selection uses the person's own exercise settings and otherwise the short daily profile", () => {
  const f = fixture(), task = f.C.Tasks.find(task => task.id === "dual-nback");
  f.C.Storage.setSettings(own(["dual-nback", "number-series"]));
  assert.equal(f.C.Routine.ownParams(task), null);
  assert.equal(f.C.Routine.plan().steps[0].params.variant, "position");
  f.C.Storage.setSettings({ taskParams: { "dual-nback": { ...task.params, variant: "dual", n: 4, blocks: 3 } } });
  const step = f.C.Routine.plan().steps[0];
  assert.deepEqual([step.params.variant, step.params.n, step.params.blocks], ["dual", 4, 3]);
  assert.equal(f.C.Routine.build(10).steps.find(entry => entry.taskId === "dual-nback")?.params.variant ?? "position", "position",
    "The balanced mix keeps its fixed profiles");
});

test("an edited selection updates today's open rounds and never touches finished ones", () => {
  const f = fixture();
  f.C.Storage.setSettings(own(["flanker-squared", "corsi", "sternberg"]));
  assert.equal(f.C.Routine.replan(), "today", "Nothing has been started yet");
  assert.equal(f.C.Storage.getRoutine(), null);
  f.C.Routine.start();
  finish(f, 0);
  const id = f.C.Routine.current().id, first = JSON.stringify(f.C.Routine.current().steps[0]);
  f.C.Storage.setSettings(own(["ufov", "flanker-squared", "digit-span"]));
  assert.equal(f.C.Routine.replan(), "today");
  const edited = f.C.Routine.current();
  assert.equal(edited.id, id, "The finished round still belongs to today's plan");
  assert.equal(JSON.stringify(edited.steps[0]), first);
  assert.deepEqual(ids(edited), ["flanker-squared", "ufov", "digit-span"]);
  assert.equal(f.C.Routine.next().step.taskId, "ufov");
  finish(f, 1);
  f.C.Storage.setSettings(own(["flanker-squared", "ufov"]));
  assert.equal(f.C.Routine.replan(), "today");
  assert.ok(f.C.Routine.current().completedAt, "Removing the last open round completes the day");
  const done = JSON.stringify(f.C.Routine.current());
  f.C.Storage.setSettings(own(["matrix-reasoning"]));
  assert.equal(f.C.Routine.replan(), "tomorrow");
  assert.equal(JSON.stringify(f.C.Routine.current()), done);
  f.setTime(86400000);
  assert.deepEqual(ids(f.C.Routine.plan()), ["matrix-reasoning"]);
});

test("editing before the first round simply replaces today's plan, and ordinary settings changes do not", () => {
  const f = fixture();
  f.C.Routine.start();
  const before = JSON.stringify(f.C.Routine.current());
  f.C.Storage.setSettings(own(["corsi"]));
  assert.equal(JSON.stringify(f.C.Routine.current()), before, "Only an explicit save of the daily training replans");
  assert.equal(f.C.Routine.replan(), "today");
  assert.deepEqual(ids(f.C.Routine.preview()), ["corsi"]);
});

test("invalid selections are refused in settings and backups before anything changes", async () => {
  const f = fixture(), initial = JSON.stringify(f.C.Storage.snapshot());
  for (const next of [{ routineTasks: "corsi" }, { routineTasks: ["corsi", "corsi"] }, { routineTasks: [""] }, { routineTasks: [7] },
    { routineTasks: ["x".repeat(81)] }, { routineTasks: Array.from({ length: 33 }, (_, index) => `task-${index}`) },
    { routineTasks: null }, { routineCustom: "yes" }, { routineRotate: 1 }]) {
    assert.throws(() => f.C.Storage.setSettings(next), /preferences\.selectionInvalid/);
    assert.equal(JSON.stringify(f.C.Storage.snapshot()), initial);
    const incoming = JSON.parse(initial);
    Object.assign(incoming.settings, next);
    await assert.rejects(f.C.Storage.importAll({ text: async () => JSON.stringify(incoming) }), /data.invalid/);
    assert.equal(JSON.stringify(f.C.Storage.snapshot()), initial);
  }
  assert.notEqual(f.C.t("preferences.selectionInvalid"), "preferences.selectionInvalid");
  f.C.Storage.setSettings(own(["corsi"]));
  f.C.Routine.start();
  for (const change of [routine => { routine.minutes = 0; }, routine => { routine.minutes = 601; }, routine => { routine.custom = "yes"; },
    routine => { delete routine.custom; routine.minutes = 3; }, routine => { routine.steps = []; }]) {
    const incoming = JSON.parse(JSON.stringify(f.C.Storage.snapshot()));
    change(incoming.routine);
    await assert.rejects(f.C.Storage.importAll({ text: async () => JSON.stringify(incoming) }), /data.invalid/);
  }
});

test("calendar reminders last as long as the chosen training", () => {
  const f = fixture(), now = new Date(2026, 0, 1, 10), duration = () => /DURATION:PT(\d+)M/.exec(f.C.Routine.calendar(undefined, now))[1];
  assert.equal(duration(), "10");
  f.C.Storage.setSettings(own(["dual-nback", "matrix-reasoning", "corsi", "ufov"]));
  assert.equal(Number(duration()), f.C.Routine.plan().minutes);
  assert.ok(Number(duration()) > 10);
});

test("every exercise has its own decorative preview", () => {
  const { C } = fixture();
  assert.deepEqual([...C.Art.ids].sort(), Array.from(C.Tasks, task => task.id).sort());
  const drawings = C.Tasks.map(task => C.Art.task(task.id));
  assert.equal(new Set(drawings).size, C.Tasks.length);
  for (const drawing of drawings) {
    assert.match(drawing, /<svg[^>]+aria-hidden="true"/);
    assert.doesNotMatch(drawing, /<script|style=|on\w+=/i);
  }
});
