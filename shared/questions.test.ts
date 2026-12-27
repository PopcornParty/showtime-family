import assert from "node:assert/strict";
import test from "node:test";
import { QUESTIONS, ROUNDS, roundQuestions, buildQuestionSets } from "./questions";
import { shuffleWith } from "./shuffle";

test("the show contains all six unique rounds", () => {
  assert.equal(ROUNDS.length, 6);
  assert.equal(new Set(ROUNDS.map((round) => round.id)).size, ROUNDS.length);
});

test("every round has enough questions to play", () => {
  for (const round of ROUNDS) {
    assert.ok(roundQuestions(round.id).length >= 3, `${round.title} needs at least three questions`);
  }
});

test("question IDs are unique and every question has valid core content", () => {
  assert.equal(new Set(QUESTIONS.map((question) => question.id)).size, QUESTIONS.length);
  for (const question of QUESTIONS) {
    assert.ok(question.prompt.trim(), `${question.id} is missing a prompt`);
    assert.ok(question.category.trim(), `${question.id} is missing a category`);
    assert.ok(question.explanation.trim(), `${question.id} is missing an explanation`);
    assert.ok(Number.isFinite(question.timeLimit) && question.timeLimit >= 10, `${question.id} has an invalid time limit`);
  }
});

test("no two questions reuse the same prompt", () => {
  const prompts = QUESTIONS.map((question) => question.prompt.trim().toLocaleLowerCase());
  assert.equal(new Set(prompts).size, prompts.length, "every question needs its own prompt");
});

test("choice questions have distinct options and a valid answer", () => {
  for (const question of QUESTIONS.filter((item) => item.type !== "number" && item.type !== "mystery")) {
    assert.ok(question.options && question.options.length >= 2, `${question.id} needs at least two options`);
    assert.equal(new Set(question.options).size, question.options.length, `${question.id} has duplicate options`);
    if (question.answer !== "") {
      assert.ok(question.options.includes(String(question.answer)), `${question.id} answer is not one of its options`);
    }
  }
});

test("estimation questions use finite numeric answers and units", () => {
  for (const question of QUESTIONS.filter((item) => item.type === "number")) {
    assert.equal(typeof question.answer, "number", `${question.id} answer must be numeric`);
    assert.ok(Number.isFinite(question.answer), `${question.id} answer must be finite`);
    assert.ok(question.unit?.trim(), `${question.id} needs a unit`);
    assert.ok(Number.isFinite(question.sliderMax) && question.sliderMax! > Number(question.answer), `${question.id} needs a slider maximum above its answer`);
  }
});

test("mystery questions have exactly three usable clues", () => {
  for (const question of QUESTIONS.filter((item) => item.type === "mystery")) {
    assert.equal(question.clues?.length, 3, `${question.id} needs exactly three clues`);
    assert.ok(question.clues?.every((clue) => clue.trim()), `${question.id} has an empty clue`);
    assert.ok(String(question.answer).trim(), `${question.id} needs an answer`);
  }
});

test("the curated bank contains exactly 440 curated questions", () => {
  const expectedCounts = {
    "big-quiz": 87,
    "closest-wins": 71,
    "higher-lower": 72,
    "prediction-room": 80,
    "mystery-box": 66,
    "final-showdown": 64
  } as const;
  for (const [roundId, expected] of Object.entries(expectedCounts)) {
    assert.equal(roundQuestions(roundId as keyof typeof expectedCounts).length, expected, `${roundId} should contain exactly ${expected} questions`);
  }
  assert.equal(QUESTIONS.length, 440, "the complete Full Show bank should contain exactly 440 questions");
});

test("the new bank adds no further space questions", () => {
  assert.equal(QUESTIONS.filter((question) => question.category === "SPACE").length, 3);
});

test("Herd Mentality has fifty-nine majority-vote polls", () => {
  const polls = QUESTIONS.filter((question) => question.category === "HERD MENTALITY");
  assert.equal(polls.length, 59);
  assert.ok(polls.every((question) => question.roundId === "prediction-room" && question.type === "prediction" && question.answer === ""));
});

test("Group Mix selects 75% of each round and Quick Show remains 18 questions", () => {
  const familyMixCount = ROUNDS.reduce((total, round) => total + Math.ceil(roundQuestions(round.id).length * 0.75), 0);
  const quickShowCount = ROUNDS.reduce((total, round) => total + Math.min(3, roundQuestions(round.id).length), 0);
  assert.equal(familyMixCount, 332);
  assert.equal(quickShowCount, 18);
});

test("a shuffled Full Show includes each question once and never repeats one", () => {
  for (const round of ROUNDS) {
    const original = roundQuestions(round.id);
    const selected = shuffleWith(original, (max) => max - 1);
    assert.equal(selected.length, original.length, `${round.id} must keep every question`);
    assert.equal(new Set(selected.map((question) => question.id)).size, selected.length, `${round.id} must not repeat a question`);
    assert.deepEqual([...selected.map((question) => question.id)].sort(), [...original.map((question) => question.id)].sort());
  }
});


test("the specialised show formats contain only their advertised question types", () => {
  const random = () => 0.37;
  const herd = buildQuestionSets("start-herd", {}, random).flat();
  assert.equal(herd.length, 71, "include 59 Herd Mentality polls and 12 original family polls");
  assert.ok(herd.every((question) => question.roundId === "prediction-room" && question.type === "prediction" && question.answer === ""));
  const mysteries = buildQuestionSets("start-mystery", {}, random).flat();
  assert.ok(mysteries.length > 0);
  assert.ok(mysteries.every((question) => question.type === "mystery"));
  const brain = buildQuestionSets("start-brain", {}, random).flat();
  assert.ok(brain.every((question) => !["prediction-room", "mystery-box"].includes(question.roundId)));
});

test("Blitz and Party Mix have fixed lengths and no duplicate questions", () => {
  for (const [mode, count] of [["start-blitz", 24], ["start-party", 36]] as const) {
    const selected = buildQuestionSets(mode, {}, () => 0.41).flat();
    assert.equal(selected.length, count);
    assert.equal(new Set(selected.map((question) => question.id)).size, selected.length);
  }
});

test("custom shows honour selected rounds and the requested question cap", () => {
  const selected = buildQuestionSets("start-custom", { rounds: ["big-quiz", "mystery-box"], questionCount: 12 }, () => 0.29).flat();
  assert.equal(selected.length, 12);
  assert.ok(selected.every((question) => question.roundId === "big-quiz" || question.roundId === "mystery-box"));
  assert.equal(new Set(selected.map((question) => question.id)).size, selected.length);
});

test("focused game modes contain only their advertised round", () => {
 const cases=[["start-spotlight","big-quiz"],["start-estimation","closest-wins"],["start-comparison","higher-lower"],["start-final","final-showdown"]] as const;
 for(const [mode,roundId] of cases){
  const selected=buildQuestionSets(mode,{},()=>0.31).flat();
  assert.ok(selected.length>0,mode+" should contain questions");
  assert.ok(selected.every(question=>question.roundId===roundId),mode+" should stay in its selected round");
  assert.equal(new Set(selected.map(question=>question.id)).size,selected.length);
 }
});
test("Speed Run has thirty unique questions with a twelve-second maximum",()=>{
 const selected=buildQuestionSets("start-speed",{},()=>0.23).flat();
 assert.equal(selected.length,30);
 assert.equal(new Set(selected.map(question=>question.id)).size,30);
 assert.ok(selected.every(question=>question.timeLimit<=12));
});

test("Group Mix uses the 75% mode and never repeats a question", () => {
  const selected = buildQuestionSets("start-medium", {}, () => 0.41).flat();
  assert.equal(selected.length, 332);
  assert.equal(new Set(selected.map((question) => question.id)).size, selected.length);
});
