export const workspace = {
  createFileSystemWatcher: () => ({
    onDidChange: () => {},
    onDidDelete: () => {},
    onDidCreate: () => {},
    dispose: () => {},
  }),
  workspaceFolders: [],
  findFiles: async () => [],
};

export class MarkdownString {
  value = '';
  isTrusted = false;
  supportHtml = false;
  appendMarkdown(val: string) {
    this.value += val;
  }
  appendCodeblock(code: string, lang?: string) {
    this.value += code;
  }
}

export class Range {
  constructor(
    public startLine: number,
    public startChar: number,
    public endLine: number,
    public endChar: number
  ) {}
}

export class Hover {
  constructor(public contents: any, public range?: any) {}
}
