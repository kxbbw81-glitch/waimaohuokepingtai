export function ok(res, data = {}, message = "success") {
  res.json({ code: 0, message, data });
}

export function fail(res, status, message, code = status) {
  res.status(status).json({ code, message, data: null });
}
