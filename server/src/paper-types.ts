import type { AnyPaperType } from "@inkantation/skeleton/core";

/**
 * Every paper type the server can extract. Apps add theirs here, e.g.
 *   import { mazePaperType } from "@inkantation/app-maze/paper-type";
 *
 * The skeleton never imports apps; this host package is where they meet.
 */
export const paperTypes: AnyPaperType[] = [];
