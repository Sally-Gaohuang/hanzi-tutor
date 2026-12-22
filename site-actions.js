// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// A read can change which character is on the card, but not the visitor's quiz
// progress or any record, so showing a character is a read. Start quiz and submit
// answer change the quiz, so they are writes. Every operation refuses bad input by
// returning {ok: false, reason, field} and changes nothing; it throws only on
// unexpected failures. Operations do not move focus.
// Import the page script by the EXACT same URL the page uses (including the
// ?v= cache-busting query in index.html), or the browser executes script.js
// twice: every click handler registers twice, so toggles open-then-close in
// one click and progression handlers fight each other. Bump both together.
import { App } from "./script.js?v=20261222k";
import { characterIds } from "./bank.js?v=20261222k";
import { loadQaBank, searchQa } from "./qa-data.js?v=20261222k";

export const CHARACTER_IDS = characterIds();

/**
 * Describes the site's operations as actions the agents can call.
 *
 * Each action wraps a function the page already uses, so the assistant and the manual
 * UI share one set of rules. The runtime validates arguments against inputSchema before
 * execute runs.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchQaAction());
    actions.register(SiteActions.showCharacterAction());
    actions.register(SiteActions.startQuizAction());
    actions.register(SiteActions.submitAnswerAction());
    actions.register(SiteActions.showScoreAction());
    actions.register(SiteActions.startRaceAction());
    actions.register(SiteActions.startFamilyRaceAction());
    actions.register(SiteActions.submitAssemblyAction());
    actions.register(SiteActions.showRaceScoreAction());
    actions.register(SiteActions.getWorkshopStateAction());
    actions.register(SiteActions.startWorkshopLevelAction());
    actions.register(SiteActions.spinWheelAction());
    actions.register(SiteActions.submitWorkshopAnswerAction());
    actions.register(SiteActions.submitWorkshopBuildAction());
  }


  /**
   * Describe the read action that searches the prebuilt 汉字问答 bank.
   * Answers are written in advance; this never calls a live service.
   */
  static searchQaAction() {
    return {
      name: "search_qa",
      description: "Search the 汉字问答 bank, only when the visitor asks. Keyword e.g. 包； optional category. Returns pre-written answers.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          keyword: { type: "string" },
          category: { type: "string" },
        },
        additionalProperties: false,
      },
      execute: async (args) => {
        const bank = await loadQaBank();
        const results = searchQa(bank, args?.keyword || "", args?.category || "全部");
        return { ok: true, count: results.length, results: results.slice(0, 10) };
      },
    };
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_tutor_state",
      description: "Read the 31 character cards, the character on the card, and the quiz state. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }

  /**
   * Describe the read that shows one character on the card.
   *
   * :return: The action definition.
   */
  static showCharacterAction() {
    return {
      name: "show_character",
      description: "Show one character from the 31-character bank on the card. Changes only which character is on the card. Call it when the visitor asks about a character or to see one.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          charId: {
            type: "string",
            enum: CHARACTER_IDS,
            description: "The character to show, from the 31-character bank.",
          },
        },
        required: ["charId"],
        additionalProperties: false,
      },
      execute: SiteActions.showCharacter,
    };
  }

  /**
   * Show a character through the page's own function.
   *
   * :param args: The validated arguments with charId.
   * :return: The character shown, or {ok: false, reason} when the site refuses it.
   */
  static showCharacter(args) {
    return App.page.showCharacter(args.charId);
  }

  /**
   * Describe the write that starts a quiz.
   *
   * :return: The action definition.
   */
  static startQuizAction() {
    return {
      name: "start_quiz",
      description: "Start a new 5-question quiz on the 31 characters, only when the visitor asks. A new quiz replaces any quiz in progress. Each question asks for the pinyin or the meaning of a character, with four options.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.startQuiz,
    };
  }

  /**
   * Start a quiz through the page's own function.
   *
   * :return: The new quiz state.
   */
  static startQuiz() {
    return App.page.startQuiz();
  }

  /**
   * Describe the write that marks an answer.
   *
   * :return: The action definition.
   */
  static submitAnswerAction() {
    return {
      name: "submit_answer",
      description: "Mark the visitor's answer to the current quiz question, only when the visitor asks or answers a question. Use the letter A–D or the exact option they gave. Changes the quiz score. A wrong option is refused.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          answer: {
            type: "string",
            maxLength: 20,
            description: "The visitor's answer: a letter A–D, or the pinyin or meaning shown as an option.",
          },
        },
        required: ["answer"],
        additionalProperties: false,
      },
      execute: SiteActions.submitAnswer,
    };
  }

  /**
   * Mark an answer through the page's own function.
   *
   * :param args: The validated arguments with answer.
   * :return: Whether the answer was right, the correct answer and the score, or {ok: false, reason} when the site refuses it.
   */
  static submitAnswer(args) {
    return App.page.submitAnswer(args.answer);
  }

  /**
   * Describe the read that returns the quiz score.
   *
   * :return: The action definition.
   */
  static showScoreAction() {
    return {
      name: "show_score",
      description: "Read the quiz score so far: questions answered, how many correct, and whether the quiz is finished. Changes nothing. Call it when the visitor asks how they are doing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.showScore,
    };
  }

  /**
   * Read the score through the page's own function.
   *
   * :return: The quiz score.
   */
  static showScore() {
    return App.page.getScore();
  }

  /**
   * Describe the write that starts a radical-race game.
   *
   * :return: The action definition.
   */
  static startRaceAction() {
    return {
      name: "start_race",
      description: "Start a new 5-round radical-race game, only when the visitor asks. A new race replaces any race in progress. Each round gives a pinyin and meaning clue and a tray of component tiles; the player taps the tiles in the right order within 30 seconds. Returns the first round's clue and tray — never the character itself.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.startRace,
    };
  }

  /**
   * Start a race through the page's own function.
   *
   * :return: The new race state.
   */
  static startRace() {
    return App.page.startRace();
  }

  /**
   * Describe the write that starts a family race on one 形声字 family.
   *
   * :return: The action definition.
   */
  static startFamilyRaceAction() {
    return {
      name: "start_family_race",
      description: "Start a new 5-round family race on one sound family — 包 or 马 — only when the visitor asks. A new race replaces any race in progress. Each round gives a pinyin and meaning clue and a tray of tiles; the player taps them in the right order within 30 seconds. Returns the first round's clue and tray — never the character itself. ",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          family: {
            type: "string",
            enum: ["包", "马"],
            description: "The sound family to play: 包 (pào, pǎo, bào, páo) or 马 (ma, mā, mà, mǎ).",
          },
        },
        required: ["family"],
        additionalProperties: false,
      },
      execute: SiteActions.startFamilyRace,
    };
  }

  /**
   * Start a family race through the page's own function.
   *
   * :param args: The validated arguments with family.
   * :return: The new race state, or {ok: false, reason} when the site refuses it.
   */
  static startFamilyRace(args) {
    return App.page.startFamilyRace(args.family);
  }

  /**
   * Describe the write that marks one race round's assembly.
   *
   * :return: The action definition.
   */
  static submitAssemblyAction() {
    return {
      name: "submit_assembly",
      description: "Submit the component sequence for the current race round, only when the visitor asks or answers a round. Give the tray tiles in assembly order. Changes the race score. A sequence that is not all in the tray, or has the wrong length, is refused.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          components: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: {
              type: "string",
              maxLength: 4,
            },
            description: "The tray tiles in assembly order, for example [\"日\", \"月\"].",
          },
        },
        required: ["components"],
        additionalProperties: false,
      },
      execute: SiteActions.submitAssembly,
    };
  }

  /**
   * Mark a race round through the page's own function.
   *
   * :param args: The validated arguments with components.
   * :return: Whether the assembly was right, the points and the next round or the final score, or {ok: false, reason} when the site refuses it.
   */
  static submitAssembly(args) {
    return App.page.submitRaceAssembly(args.components);
  }

  /**
   * Describe the read that returns the race score.
   *
   * :return: The action definition.
   */
  static showRaceScoreAction() {
    return {
      name: "show_race_score",
      description: "Read the radical-race score so far: rounds answered, how many correct, the points, and whether the race is finished. Changes nothing. Call it when the visitor asks how they are doing in the race.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.showRaceScore,
    };
  }

  /**
   * Read the race score through the page's own function.
   *
   * :return: The race score.
   */
  static showRaceScore() {
    return App.page.getRaceScore();
  }

  /**
   * Describe the read that returns the workshop game state.
   *
   * :return: The action definition.
   */
  static getWorkshopStateAction() {
    return {
      name: "get_workshop_state",
      description: "Read the workshop game state: score, streak, badge, unlocks, radicals, rule cards, wrong book, and the current question or build. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getWorkshopState,
    };
  }

  /**
   * Read the workshop state through the page's own function.
   *
   * :return: The workshop state.
   */
  static getWorkshopState() {
    return App.page.getWorkshopState();
  }

  /**
   * Describe the write that starts a workshop level.
   *
   * :return: The action definition.
   */
  static startWorkshopLevelAction() {
    return {
      name: "start_workshop_level",
      description: "Start a workshop level, only when the visitor asks. Stage 1 archive, 2 wheel, 3 workshop (120 seconds, 10 questions). A new level replaces any level in progress. Omit family and difficulty for stage 3.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          stage: {
            type: "integer",
            enum: [1, 2, 3],
            description: "Stage: 1, 2 or 3.",
          },
          family: {
            type: "string",
            enum: ["包", "青", "尧", "巴", "马"],
            description: "Family, for stages 1 and 2.",
          },
          difficulty: {
            type: "string",
            enum: ["easy", "normal", "hard"],
            description: "Level, for stages 1 and 2.",
          },
        },
        required: ["stage"],
        additionalProperties: false,
      },
      execute: SiteActions.startWorkshopLevel,
    };
  }

  /**
   * Start a workshop level through the page's own function.
   *
   * :param args: The validated arguments with stage, family and difficulty.
   * :return: The new level state, or {ok: false, reason} when the site refuses it.
   */
  static startWorkshopLevel(args) {
    return App.page.startWorkshopLevel(args.stage, args.family, args.difficulty);
  }

  /**
   * Describe the write that spins the sound wheel.
   *
   * :return: The action definition.
   */
  static spinWheelAction() {
    return {
      name: "spin_wheel",
      description: "Spin the sound wheel to a radical, only when the visitor asks. A radical that forms a character of this family opens its meaning question; any other radical only shows the fail message.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          radical: {
            type: "string",
            maxLength: 4,
            description: "A radical on the wheel.",
          },
        },
        required: ["radical"],
        additionalProperties: false,
      },
      execute: SiteActions.spinWheel,
    };
  }

  /**
   * Spin the wheel through the page's own function.
   *
   * :param args: The validated arguments with radical.
   * :return: The formed character and its question, or {ok: false, reason} when the site refuses it.
   */
  static spinWheel(args) {
    return App.page.spinWorkshopWheel(args.radical);
  }

  /**
   * Describe the write that marks a workshop answer.
   *
   * :return: The action definition.
   */
  static submitWorkshopAnswerAction() {
    return {
      name: "submit_workshop_answer",
      description: "Mark the visitor's answer to the current workshop question, only when the visitor asks or answers. Give the exact option shown. A wrong answer stays open for a retry.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          answer: {
            type: "string",
            maxLength: 20,
            description: "The exact option shown.",
          },
        },
        required: ["answer"],
        additionalProperties: false,
      },
      execute: SiteActions.submitWorkshopAnswer,
    };
  }

  /**
   * Mark a workshop answer through the page's own function.
   *
   * :param args: The validated arguments with answer.
   * :return: Whether the answer was right, the correct answer and the score, or {ok: false, reason} when the site refuses it.
   */
  static submitWorkshopAnswer(args) {
    return App.page.submitWorkshopAnswer(args.answer);
  }

  /**
   * Describe the write that builds the workshop character.
   *
   * :return: The action definition.
   */
  static submitWorkshopBuildAction() {
    return {
      name: "submit_workshop_build",
      description: "Build the current workshop character, only when the visitor asks. Give the radical tiles and the phonetic tile; the build must match the target. A wrong build only shows the fail message and counts as an attempt.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          radicals: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: {
              type: "string",
              maxLength: 4,
            },
            description: "Radical tiles to place, e.g. [\"口\", \"口\"] for 骂.",
          },
          phonetic: {
            type: "string",
            maxLength: 4,
            description: "Phonetic tile to place, e.g. \"马\".",
          },
        },
        required: ["radicals", "phonetic"],
        additionalProperties: false,
      },
      execute: SiteActions.submitWorkshopBuild,
    };
  }

  /**
   * Build the workshop character through the page's own function.
   *
   * :param args: The validated arguments with radicals and phonetic.
   * :return: The built character and its meaning question, or {ok: false, reason} when the site refuses it.
   */
  static submitWorkshopBuild(args) {
    return App.page.submitWorkshopBuild(args.radicals, args.phonetic);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
