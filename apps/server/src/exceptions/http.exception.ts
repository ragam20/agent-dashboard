export class HttpException extends Error {
  code?: string;
  public status: number;
  public message: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.code = code;
    this.message = message;
    this.status = status;
  }
}
