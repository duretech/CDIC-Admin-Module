import React from "react";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";

const BlockingProgress = ({ message }) => {
  const { t } = useCaseInsensitiveTranslation();
  return (
    <div className="im-blocking" role="alert" aria-live="assertive">
      <div className="loading" />
      <p>
        {message
          ? t(message)
          : t("Working… Large files can take several minutes. Please keep this page open.")}
      </p>
    </div>
  );
};

export default BlockingProgress;
