import React from "react";

const BlockingProgress = ({ message }) => (
  <div className="im-blocking" role="alert" aria-live="assertive">
    <div className="loading" />
    <p>{message || "Working… Large files can take several minutes. Please keep this page open."}</p>
  </div>
);

export default BlockingProgress;
