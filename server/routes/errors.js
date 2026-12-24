/**
 * Send a failure to the client. The errors with their own status are expected ones: they are given with their message.
 */
export function sendError(res, error) {
  if (error.status) {
    const { status, ...details } = error;
    res.status(status);
    res.json({ message: error.message, ...details });
  } else {
    console.log(error);
    res.status(500);
    res.json(error);
  }
}
