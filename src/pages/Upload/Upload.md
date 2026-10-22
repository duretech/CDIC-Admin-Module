# Data Upload

Route: `/upload`  
Component: `src/pages/Upload/Upload.js`  
Client: `API` (axios) and `multipartPostCall` from `src/services/index.js`

Base URL is `REACT_APP_API_URL` (`window.RUNTIME_CONFIG.REACT_APP_API_URL`, falling back to `process.env.REACT_APP_API_URL`). Every request sends `Authorization` from `sessionStorage` key `Admin_Authorization`.

The program id comes from the logged-in user:

```js
JSON.parse(sessionStorage.getItem("userData")).programuid
```

## UI

The page is a single card under the fixed header. The filter sidebar is present in code and unused (commented out).

| Region | What the user sees |
| --- | --- |
| Header breadcrumb | `Data Upload`, then each organisation in `userData.organisationUnits` (`displayName`) |
| Card title | `Data Upload` |
| File field | Native file input. Accepted types: `.xlsx` and `.xls` |
| Clear control | `✖` button, shown only after a file is chosen. Clears the name, the stored file, and the input value |
| Selected hint | `Selected: {file name}` under the input when a file is chosen |
| Download Template | Always enabled. Shows the full-page loader while the template request is in flight |
| Upload | Disabled until a file is selected. After the request is sent, a success dialog appears and the app navigates to `/uploadlogs` |
| Footer | `Powered By` and the Dure logo |

Accepted MIME types on the input:

- `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- `application/vnd.ms-excel`

Labels (`Data Upload`, `Select File`, `Download Template`, `Upload`) go through `react-i18next` (`t(...)`).

### Screen flow

```text
/upload
  ├── Download Template
  │     POST rtmpro/template/generatetemplate
  │     open res.data.url as an .xlsx download
  └── choose .xlsx / .xls
        └── Upload
              POST uploadfiletest/uploadexceldata  (multipart)
              dialog: "File sent for processing, Please check data upload logs"
              navigate to /uploadlogs
```

## API

### 1. Generate template

Used by **Download Template**.

| | |
| --- | --- |
| Method | `POST` |
| Path | `rtmpro/template/generatetemplate` |
| Client | `API.post` |
| Content-Type | `application/json` |

Request body:

```json
{
  "programuid": "<userData.programuid>"
}
```

Response used by the page:

```json
{
  "url": "https://<host>/path/to/template.xlsx"
}
```

The page reads only `res.data.url`. It builds a temporary anchor, sets `target="_blank"`, sets the download name to `Download_Template_<Date>.xlsx`, and clicks it.

UI behavior:

1. `loading` becomes `true` (full-page `Loader`).
2. On resolve, `loading` becomes `false` and the file download starts.
3. There is no `.catch`. A failed request leaves the loader up.

### 2. Upload spreadsheet

Used by **Upload**.

| | |
| --- | --- |
| Method | `POST` |
| Path | `uploadfiletest/uploadexceldata` |
| Client | `multipartPostCall` |
| Content-Type | `multipart/form-data` |

`uploadfile/uploadexceldata` is the previous path and is commented out in `Upload.js`. Upload Logs still calls that older path.

Extra headers set by `multipartPostCall`:

- `Cache-Control: no-cache`
- `Content-Security-Policy: self`
- `X-Content-Type-Options: nosniff`
- `X-XSS-Protection: 1; mode=block`

Form fields:

| Field | Type | Value |
| --- | --- | --- |
| `file` | file | The selected spreadsheet |
| `inputjson` | string | JSON string of the object below |

`inputjson` payload:

```json
{
  "programid": "<userData.programuid>"
}
```

The page logs the axios response on success and the error on failure. It does not read a response body.

UI behavior:

1. The request is fired as soon as Upload is clicked.
2. The success dialog is shown immediately. It does not wait for the request to resolve or fail.
3. Dialog text: `File sent for processing, Please check data upload logs`.
4. Closing the dialog navigates to `/uploadlogs`.

## Session values this page reads

| Key | Field | Use |
| --- | --- | --- |
| `userData` | `programuid` | Template body and upload `inputjson.programid` |
| `userData` | `organisationUnits` | Breadcrumb (`id`, `displayName`) |
| `userData` | `orguid` | Default organisation id on mount |
| `Admin_Authorization` | — | `Authorization` header on both calls |
