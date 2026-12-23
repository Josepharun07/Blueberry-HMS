let handlerPromise;

function loadHandler() {
  if (!handlerPromise) {
    handlerPromise = Promise.resolve().then(() => require('../../apps/api-core/dist/vercel').default);
  }
  return handlerPromise;
}

module.exports = async (req, res) => {
  try {
    const handler = await loadHandler();
    return handler(req, res);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'API failed to start';
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ message }));
  }
};
