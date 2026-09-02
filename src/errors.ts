export class FolderOrientedAgentsError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "FolderOrientedAgentsError";
  }
}
