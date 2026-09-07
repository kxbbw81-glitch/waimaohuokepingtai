import { acquisitionEngine } from "../services/acquisitionEngine.js";
import { codexBridge } from "../services/codexBridge.js";
import { imapService } from "../services/imapService.js";
import { ok } from "../utils/respond.js";

// 统一捕获异步连接异常，响应中不包含密钥或原始服务端错误。
const action = fn => async (req, res, next) => {
  try { ok(res, await fn(req)); } catch (error) { next(error); }
};
export const connectionController = {
  search: action(req => acquisitionEngine.settings(req.auth.id)),
  saveSearch: action(req => acquisitionEngine.save(req.auth.id, req.body)),
  codex: action(req => ({ ...codexBridge.status(req.auth.id), userId: req.auth.id })),
  imap: action(req => imapService.settings(req.auth.id, req.params.id)),
  saveImap: action(req => imapService.save(req.auth.id, req.params.id, req.body)),
  testImap: action(req => imapService.test(req.auth.id, req.params.id)),
  sync: action(req => imapService.sync(req.auth.id, req.params.id))
};
