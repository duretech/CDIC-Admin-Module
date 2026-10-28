import React from "react";
import {
  useTable,
  usePagination,
  useGlobalFilter,
  useAsyncDebounce,
} from "react-table";
import Form from "react-bootstrap/Form";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPencil,
  faCancel,
  faUserCheck,
  faFileExcel,
} from "@fortawesome/free-solid-svg-icons";
import useCaseInsensitiveTranslation from "../../hooks/useCaseInsensitiveTranslation";
import swal from "sweetalert";

const getErrorFilePath = (fileUrl) => {
  if (!fileUrl) return null;

  let path = fileUrl;
  try {
    if (fileUrl.startsWith("http")) {
      path = new URL(fileUrl).pathname;
    }
  } catch {
    path = fileUrl;
  }

  const lastDot = path.lastIndexOf(".");
  if (lastDot === -1) return `${path}_onlyError`;
  return `${path.slice(0, lastDot)}_onlyError${path.slice(lastDot)}`;
};

/** Prefer explicit error URL fields from import-mapping / upload logs. */
const resolveErrorFileCandidates = (row, fileUrl) => {
  const candidates = [];
  const push = (u) => {
    if (u && !candidates.includes(u)) candidates.push(u);
  };
  if (row) {
    push(row.errorFileUrl);
    push(row.errorfileurl);
    push(row.error_file_url);
    push(row.errorFile);
  }
  push(getErrorFilePath(fileUrl));
  // Some imports append _error before the extension instead of _onlyError.
  if (fileUrl) {
    try {
      let path = fileUrl;
      if (fileUrl.startsWith("http")) path = new URL(fileUrl).pathname;
      const lastDot = path.lastIndexOf(".");
      if (lastDot !== -1) {
        push(`${path.slice(0, lastDot)}_error${path.slice(lastDot)}`);
      }
    } catch {
      /* ignore */
    }
  }
  return candidates.filter(Boolean);
};

const openDownload = (url) => {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const checkFileExists = async (path) => {
  try {
    let response = await fetch(path, { method: "HEAD" });
    if (response.ok) return true;
    if (response.status === 404) return false;
    if (response.status === 405 || response.status === 403) {
      response = await fetch(path, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
      });
      if (response.status === 404) return false;
      return response.ok || response.status === 206;
    }
    return false;
  } catch {
    return false;
  }
};

function ErrorFileCell({ fileUrl, status, row }) {
  const { t } = useCaseInsensitiveTranslation();
  const [checking, setChecking] = React.useState(false);
  const candidates = resolveErrorFileCandidates(row?.original || row, fileUrl);

  const showNoErrorFileMessage = () => {
    swal({
      title: "",
      text: t("No error file generated for this entry"),
      icon: "info",
      button: t("Close") || "Close",
    });
  };

  const handleClick = async () => {
    if (!candidates.length) {
      showNoErrorFileMessage();
      return;
    }

    setChecking(true);
    let found = null;
    for (const path of candidates) {
      // Absolute URLs from import mapping — try open directly after a quick check.
      if (/^https?:\/\//i.test(path)) {
        const exists = await checkFileExists(path);
        if (exists) {
          found = path;
          break;
        }
        continue;
      }
      if (await checkFileExists(path)) {
        found = path;
        break;
      }
    }
    setChecking(false);

    if (found) {
      openDownload(found);
    } else {
      showNoErrorFileMessage();
    }
  };

  if (status === "Processing..." || status === "Processing..") {
    return null;
  }

  return (
    <button
      className="btn btn-primary"
      onClick={handleClick}
      disabled={checking}
    >
      <FontAwesomeIcon className="mr-0" icon={faFileExcel} />
    </button>
  );
}

function GlobalFilter({
  preGlobalFilteredRows,
  globalFilter,
  setGlobalFilter,
}) {
  const count = preGlobalFilteredRows.length;
  const { t, i18n } = useCaseInsensitiveTranslation();

  const [value, setValue] = React.useState(globalFilter);
  const onChange = useAsyncDebounce((value) => {
    setGlobalFilter(value || undefined);
  });

  return (
    <span>
      {t("Search")}:{" "}
      <input
        value={value || ""}
        onChange={(e) => {
          setValue(e.target.value);
          onChange(e.target.value);
        }}
        placeholder={`${count} ` + t("Cases") + `...`}
        style={{
          fontSize: "1.1rem",
          border: "0",
        }}
      />
    </span>
  );
}

const Table = (props) => {
  // console.log(props)
  const { t, i18n } = useCaseInsensitiveTranslation();

  const data = React.useMemo(() => props.userData, []);
  const deactivateClient = (user) => {
    props.deactivateUser(user);
  };
  const activateClient = (user) => {
    props.activateUser(user);
  };

  const columns = React.useMemo(
    () =>
      props.dummyVariable
        ? [
          {
            Header: "Uploaded by",
            accessor: "username",
          },
          {
            Header: "Total Entries",
            accessor: "totalentries",
          },
          {
            Header: "Valid",
            accessor: "validentries",
          },
          {
            Header: "Invalid",
            accessor: "invalidentries",
          },
          {
            Header: "Upload Date",
            accessor: "uploaddate",
          },
          {
            Header: "URL",
            accessor: "fileurl",
          },
          // {
          //   Header: 'Phone number',
          //   accessor: 'Phone number',
          // },

          // {
          //   Header: 'Date Of Reg.',
          //   accessor: 'dateofreg',
          // },
          // {
          //   Header: 'Deactivate',
          //   Cell: props => <button className="btn btn-primary"
          //     onClick={(e) => {
          //       deactivateClient(props?.row?.original)
          //     }}><FontAwesomeIcon className='mr-0' icon={faCancel} /></button>,
          //   accessor: 'Deactivate',
          // }
        ]
        : [
          {
            Header: "Uploaded by",
            accessor: "username",
          },
          {
            Header: "Total Entries",
            accessor: "totalentries",
          },
          {
            Header: "Valid",
            accessor: "validentries",
          },
          {
            Header: "Invalid",
            accessor: "invalidentries",
          },
          {
            Header: "Upload Date",
            accessor: "uploaddate",
          },
          {
            Header: "Status",
            accessor: (row) => row.status ? t(row.status) : '',
            id:'Status'
          },
          // {
          //   Header: 'URL',
          //   accessor: 'fileurl',
          // },
          // {
          //   Header: 'District',
          //   accessor: 'District',
          // },
          // {
          //   Header: 'Facility Name',
          //   accessor: 'Facility Name',
          // },
          // {
          //   Header: 'Phone number',
          //   accessor: 'Phone number',
          // },

          // {
          //   Header: 'Date Of Reg.',
          //   accessor: 'dateofreg',
          // },
          // {
          //   Header: "Response File",
          //   Cell: (props) => (
          //     <a href={props.cell.value} target="_blank">
          //       <button className="btn btn-primary">
          //         <FontAwesomeIcon className="mr-0" icon={faFileExcel} />
          //       </button>
          //     </a>
          //   ),
          //   accessor: "fileurl",
          // },
          {
            Header: "Response File",
            accessor: "fileurl",
            Cell: ({ row, value }) => {
              const status = row.original.status;
              const responseUrl =
                row.original.responseFileUrl ||
                row.original.responsefileurl ||
                row.original.fileurl ||
                value;

              // Hide/disable when processing
              if (status === "Processing..." || status === "Processing..") {
                return null;
              }

              if (!responseUrl) {
                return null;
              }

              return (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openDownload(responseUrl)}
                >
                  <FontAwesomeIcon className="mr-0" icon={faFileExcel} />
                </button>
              );
            },
          },
          {
            Header: "Error File",
            accessor: "fileurl",
            id: "errorfile",
            Cell: ({ row, value }) => (
              <ErrorFileCell
                fileUrl={value}
                status={row.original.status}
                row={row}
              />
            ),
          },
        ],
    [t, i18n.language, props.dummyVariable]
  );

  const {
    getTableProps,
    getTableBodyProps,
    headerGroups,
    prepareRow,
    state,
    page,
    preGlobalFilteredRows,
    setGlobalFilter,
    canPreviousPage,
    canNextPage,
    pageOptions,
    pageCount,
    gotoPage,
    nextPage,
    previousPage,
    setPageSize,
    state: { pageIndex, pageSize },
  } = useTable(
    {
      columns,
      data,
      initialState: { pageIndex: 0 },
    },
    useGlobalFilter,
    usePagination
  );
  return (
    <>
      <div className="pagination headerfixedcontainer subnavheaderfixedcontainer"  >
        <div className="alertfiltercontainer" style={{ display: "none" }}></div>
        <GlobalFilter
          preGlobalFilteredRows={preGlobalFilteredRows}
          globalFilter={state.globalFilter}
          setGlobalFilter={setGlobalFilter}
          style={{ marginRight: "10px" }}
        />
        <button
          style={{ marginLeft: "10px" }}
          onClick={() => gotoPage(0)}
          disabled={!canPreviousPage}
        >
          {"<<"}
        </button>{" "}
        <button onClick={() => previousPage()} disabled={!canPreviousPage}>
          {"<"}
        </button>{" "}
        <button onClick={() => nextPage()} disabled={!canNextPage}>
          {">"}
        </button>{" "}
        <button onClick={() => gotoPage(pageCount - 1)} disabled={!canNextPage}>
          {">>"}
        </button>{" "}
        <span>
          {t("Page")} {/* <strong> */}
          {pageIndex + 1} {t("of")} {pageOptions.length}
          {/* </strong>{" "} */}
        </span>
        <span>
          | {t("Go to page")}:{" "}
          <input
            type="number"
            min="1"
            max={pageOptions.length}
            defaultValue={pageIndex + 1}
            onKeyDown={(e) => {
              if (
                !["Backspace", "Tab", "ArrowLeft", "ArrowRight", "Delete"].includes(e.key) &&
                !/^[0-9]$/.test(e.key)
              ) {
                e.preventDefault();
              }
            }}
            onInput={(e) => {
              e.target.value = e.target.value.replace(/[^0-9]/g, ""); // Remove non-numeric characters
            }}
            onChange={(e) => {
              const page = e.target.value ? Number(e.target.value) - 1 : 0;
              gotoPage(page);
            }}
            onBlur={(e) => {
              if (e.target.value.trim() === "" || e.target.value.trim() === "0") {
                e.target.value = 1;
                gotoPage(0);
              }
            }}
            style={{ width: "100px" }}
          />
        </span>{" "}
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
          }}
        >
          {[10, 50, 100].map((pageSize) => (
            <option key={pageSize} value={pageSize}>
              {t("Show")} {pageSize}
            </option>
          ))}
        </select>
      </div>
      <div style={{
        width: "100%",
        overflowX: "auto", // Horizontal scroll
        overflowY: "auto", // Vertical scroll
        maxHeight: "400px", // Set the max height for vertical scroll
      }}>

        <table
          {...getTableProps()}
          className="linelistTable"
          style={{ width: "90%", marginTop: "100px" }}
        >
          <thead>
            {headerGroups.map((headerGroup) => (
              <tr {...headerGroup.getHeaderGroupProps()}>
                {headerGroup.headers.map((column) => (
                  <th {...column.getHeaderProps()}>{t(column.render("Header"))}</th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody {...getTableBodyProps()}>
            {page.map((row, i) => {
              prepareRow(row);
              return (
                <tr {...row.getRowProps()}>
                  {row.cells.map((cell) => {
                    return (
                      <td {...cell.getCellProps()}>{cell.render("Cell")}</td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </>
  );
};
export default Table;
