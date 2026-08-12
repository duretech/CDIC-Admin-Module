const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function (app) {
  const target =
    process.env.REACT_APP_BASE_URL || "https://stagingcdic.imonitorplus.com/";

  app.use(
    "/excelupload",
    createProxyMiddleware({
      target,
      changeOrigin: true,
      secure: false,
    })
  );
};
