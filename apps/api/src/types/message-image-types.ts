import type { ParamsDictionary } from "express-serve-static-core";

interface GetMessageImageReqParams extends ParamsDictionary {
  fileName: string;
}

interface GetMessageImageValidatedReq {
  fileName: string;
  // Unix time in seconds.
  expires: number;
  signature: string;
}

export type { GetMessageImageReqParams, GetMessageImageValidatedReq };
