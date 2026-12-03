// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Both actions are reads: they change only which idioms the page lists, never any
// record. Every operation refuses bad input by returning {ok: false, reason, field}
// and changes nothing; it throws only on unexpected failures. Operations do not move
// focus.
// Import the page script by the same URL the page uses (no ?v= query), or the actions
// get a second, separate copy of the page state.
import { App } from "./script.js";
import { characterIds } from "./bank.js";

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
    actions.register(SiteActions.findIdiomsAction());
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_idiom_state",
      description: "Read the 41-idiom draft bank and which idioms the page lists. Changes nothing. Call it before answering about an idiom. The bank is a draft — Sally has not verified every entry — so say so when you use it.",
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
   * Describe the read that finds idioms using one character.
   *
   * :return: The action definition.
   */
  static findIdiomsAction() {
    return {
      name: "find_idioms",
      description: "Find the idioms in the 41-idiom bank that use one character from the 31-character bank. Changes only which idioms the page lists. Every one of the 31 characters has at least one idiom in this bank.: then it returns an empty list, not a refusal.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          char: {
            type: "string",
            enum: CHARACTER_IDS,
            description: "The character the idioms must use, from the 31-character bank.",
          },
        },
        required: ["char"],
        additionalProperties: false,
      },
      execute: SiteActions.findIdioms,
    };
  }

  /**
   * Find idioms through the page's own function.
   *
   * :param args: The validated arguments with char.
   * :return: The idioms found, or {ok: false, reason} when the site refuses it.
   */
  static findIdioms(args) {
    return App.page.findIdioms(args.char);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
