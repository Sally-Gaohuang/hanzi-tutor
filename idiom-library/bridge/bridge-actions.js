// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// This site shares both of its reads: the idiom bank, and finding the idioms that use
// one character. Both run on the site's own data, on a fresh store, as a fresh page
// would. Nothing here can see the page or what one visitor did on it.
import { IDIOM_BANK, idiomsForChar } from "../idiom-bank.js";
import { characterIds } from "../bank.js";

/**
 * Shares this site's reads with the partner sites that call its network.
 *
 * A partner's agent calls them from the partner's page. Each read runs here, in a hidden
 * frame on this site's origin, with this site's own code.
 */
class BridgeActions {
  /**
   * The sites allowed to call these reads, as exact origins with the port.
   * "*" shares a read with every site on the web: used here only for facts the public
   * page already shows, the draft idiom bank.
   */
  static CALLERS = ["*"];

  /**
   * The site's page, for facts that only its HTML holds.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.findIdiomsAction());
  }

  /**
   * Describe the shared read of the site's data and the page's facts.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      // The page's own action has the same name and input, so the network's instructions
      // fit both.
      name: "get_idiom_state",
      description: "Read the 41-idiom draft bank. Changes nothing. The bank is a draft — Sally has not verified every entry.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the site's data.
   *
   * :return: A promise of the data.
   */
  static async readState() {
    return {
      bank: IDIOM_BANK.map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })),
      bankNote: "Draft bank of 41 idioms — Sally has not verified every entry yet.",
    };
  }

  /**
   * Describe the shared read that finds idioms using one character.
   *
   * :return: The action definition.
   */
  static findIdiomsAction() {
    return {
      name: "find_idioms",
      description: "Find the idioms in the 41-idiom bank that use one character. Changes nothing. Every one of the 31 Hanzi Tutor characters has at least one idiom in this bank.: then it returns an empty list.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {
          char: {
            type: "string",
            enum: characterIds(),
            description: "The character the idioms must use, from the 31-character bank.",
          },
        },
        required: ["char"],
        additionalProperties: false,
      },
      execute: BridgeActions.findIdioms,
    };
  }

  /**
   * Find the idioms that use one character, on a fresh store, as a fresh page would.
   *
   * :param args: The arguments with char.
   * :return: A promise of the idioms found.
   */
  static async findIdioms(args) {
    const idioms = idiomsForChar(args.char);
    return { ok: true, char: args.char, count: idioms.length, idioms: idioms.map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })) };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
