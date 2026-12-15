/** A character a path in a matched shape may hold, as a regex source. */
export declare const PLAIN_PATH_CHAR: string;

/** The commit form, as it is written to a person. */
export declare const COMMIT_FORM: string;

/** A commit in the commit form: the repo it runs in and its message file. */
export interface FormCommit {
  repo: string;
  messageFile: string;
}

/** A command in the commit form, read to its repo and message file, or
 *  undefined for any other command. */
export declare function matchCommitForm(command: string): FormCommit | undefined;

/** A push in the own-branch shape: the repo it runs in, the branch, and
 *  whether it carries the lease. */
export interface FormPush {
  repo: string;
  branch: string;
  leased: boolean;
}

/** The repo a commit in the own-branch commit shape runs in, or undefined. */
export declare function matchOwnCommit(command: string): string | undefined;

/** A command in the own-branch push shape, or undefined. */
export declare function matchOwnPush(command: string): FormPush | undefined;
