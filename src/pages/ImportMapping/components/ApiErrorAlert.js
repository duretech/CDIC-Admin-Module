import React from "react";
import { Alert } from "react-bootstrap";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";

const ApiErrorAlert = ({ error, details, onClose }) => {
  const { t } = useCaseInsensitiveTranslation();
  if (!error && !(details && details.length)) return null;
  return (
    <Alert variant="danger" className="im-error-alert" dismissible={Boolean(onClose)} onClose={onClose}>
      {error && <div className="fw-semibold">{t(error)}</div>}
      {details?.length > 0 && (
        <ul className="mb-0 mt-2">
          {details.map((item, index) => (
            <li key={`${item}-${index}`}>{t(item)}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
};

export default ApiErrorAlert;
