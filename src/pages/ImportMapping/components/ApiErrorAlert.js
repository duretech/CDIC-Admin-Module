import React from "react";
import { Alert } from "react-bootstrap";

const ApiErrorAlert = ({ error, details, onClose }) => {
  if (!error && !(details && details.length)) return null;
  return (
    <Alert variant="danger" className="im-error-alert" dismissible={Boolean(onClose)} onClose={onClose}>
      {error && <div className="fw-semibold">{error}</div>}
      {details?.length > 0 && (
        <ul className="mb-0 mt-2">
          {details.map((item, index) => (
            <li key={`${item}-${index}`}>{item}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
};

export default ApiErrorAlert;
