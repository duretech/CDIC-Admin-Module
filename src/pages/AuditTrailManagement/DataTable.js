
import { faPencil } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React, { useState } from 'react';
import { useTable, usePagination, useGlobalFilter, useAsyncDebounce } from 'react-table'
import useCaseInsensitiveTranslation from "../../hooks/useCaseInsensitiveTranslation";
import exportFromJSON from 'export-from-json'  
import { Button, Dropdown } from "react-bootstrap";
import {exportCSV, exportExcel} from '../../components/Helper'


function GlobalFilter({ preGlobalFilteredRows, globalFilter, setGlobalFilter }) {
  const { t } = useCaseInsensitiveTranslation();
  const count = preGlobalFilteredRows.length;
  const [value, setValue] = React.useState(globalFilter);

  const onChange = useAsyncDebounce((value) => {
    setGlobalFilter(value || undefined);
  });

  const handleClear = () => {
    setValue("");
    onChange("");
  };

  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      {t("Search")}:{" "}
      <input
        value={value || ""}
        onChange={(e) => {
          setValue(e.target.value);
          onChange(e.target.value);
        }}
        placeholder={`${count}` + " " +t("Cases") + `...`}
        title={t('Global Search')}
        style={{
          fontSize: "1.1rem",
          // border: "1px solid #ccc",
          // padding: "8px 30px 8px 10px", // Padding for clear button
          borderRadius: "4px",
          // width: "250px",
        }}

      />
      {value && (
        <button
          onClick={handleClear}
          style={{
            position: "absolute",
            top: "50%",
            right: "-7px",
            transform: "translateY(-50%)",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            fontSize: "1.5rem",
            color: "#000",
          }}
        >
          &times;
        </button>
      )}
    </span>
  );
}


const Table = (props) => {
  const { t, i18n } = useCaseInsensitiveTranslation();

  const data = React.useMemo(
    () => props.userData,
    []
  )
  const formatExcelText = (value) => {
      if (!value) return "";
      // Add a space prefix to force text format in Excel
      return ` ${value}`;
  };
  const exportData = data.map(row => ({
    [t("Date & Time (last updated)")]: formatExcelText(row.datetime),
    [t("User")]: row.modifierusername,
    [t("Organization Unit")]: row.orgname,
    [t("Module")]: t(row.stagename),
    [t("Variable")]: t(row["(Attribute/Dataelement)"]),
    [t("Previous Value")]: row.auditvalue ? formatExcelText(t(row.auditvalue)) : "",
    [t("New Value")]: row.currentvalues ? formatExcelText(t(row.currentvalues)) : "",
    [t("Patient Unique ID")]: row.uic ? row.uic : "",
    [t("Audit Types")]: t(row.audittypes),
  }));
  const getUser = (user) => {
    props.edituser(user)
  }

  const columns = React.useMemo(
    () => [
      // {
      //   Header: 'Instance',
      //   accessor: 'instances',
      // },
      {
        Header: 'Date & Time (last updated)',
        accessor: 'datetime',
      },
      {
        Header: 'User',
        accessor: 'modifierusername',
      },
      {
        Header: 'Organization Unit',
        accessor: 'orgname',
      },
      {
        Header: 'Module',
        //Cell: props => <span>{"Level " + parseInt(props?.row?.original.level - 1)}</span>,
        accessor: (row) => t(row.stagename),
      },
      {
        Header: 'Variable',
        accessor: (row) => t(row['(Attribute/Dataelement)']),
      },
      {
        Header: 'Previous Value',
        accessor: (row) => t(row.auditvalue),
      },
      {
        Header: 'New Value',
        accessor: (row) => t(row.currentvalues),
      },
      {
        Header: 'Patient Unique ID',
        accessor: 'uic',
      },
      {
        Header: 'Audit Types',
        accessor: (row) => t(row.audittypes),
      },
      // {
      //   Header: 'Last Login',
      //   accessor: 'lastlogindetails',
      // },
    ],
    [t, i18n.language,props.dummyVariable]
  )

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
  } = useTable({
    columns,
    data,
    initialState: { pageIndex: 0 },
  },
    useGlobalFilter,
    usePagination)
  return (
    <>
      <div className="pagination">
        <div className="alertfiltercontainer" style={{ display: 'none' }}>
        </div>
        <GlobalFilter
          preGlobalFilteredRows={preGlobalFilteredRows}
          globalFilter={state.globalFilter}
          setGlobalFilter={setGlobalFilter}
          style={{ marginRight: "10px" }}
        />
        <button
          style={{ marginLeft: "15px", cursor: canPreviousPage ? "pointer" : "default", }}
          onClick={() => gotoPage(0)}
          disabled={!canPreviousPage}

        >
          {"<<"}
        </button>{" "}
        <button
          onClick={() => previousPage()}
          disabled={!canPreviousPage}
          style={{ cursor: canPreviousPage ? "pointer" : "default", }}

        >
          {"<"}
        </button>{" "}
        <button
          onClick={() => nextPage()}
          disabled={!canNextPage}
          style={{
            cursor: canNextPage ? "pointer" : "default",
          }}>
          {">"}
        </button>{" "}
        <button
          onClick={() => gotoPage(pageCount - 1)}
          disabled={!canNextPage}
          style={{
            cursor: canNextPage ? "pointer" : "default",
          }}
        >
          {">>"}
        </button>{" "}
        <span>
          {t("Page")} {" "}
          {/* <strong> */}
          {pageIndex + 1} {t("of")} {pageOptions.length}
          {/* </strong>{" "} */}
        </span>
        <span>
          | {t("Go to page")}:{" "}
          <select
            value={pageIndex + 1}
            onChange={(e) => {
              const page = Number(e.target.value) - 1;
              gotoPage(page);
            }}
            style={{ width: "100px" }}
          >
            {Array.from({ length: pageOptions.length }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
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
        {/* <Button
        className="excelDownload pl-2 btn btn-primary"
          onClick={e => {
          // console.log(data)
          const fileName = 'download'  
          const exportType = 'xls'  
          //const data = exportData
          exportFromJSON({ data, fileName, exportType})
        }}>
          {t("Excel Download")}
        </Button> */}
          <>
            <Button className={data.length == 0 ? "excelDownload pl-2 btn btn-primary disabled" :"excelDownload pl-2 btn btn-primary"} onClick={() => exportCSV(exportData)} style={{ marginLeft: "15px" }}>
                {t("Export CSV")}
            </Button>

            <Button className={data.length == 0 ? "excelDownload pl-2 btn btn-primary disabled" :"excelDownload pl-2 btn btn-primary"} onClick={() => exportExcel(exportData)}>
                {t("Export Excel")}
            </Button>
          </>
      </div>
      <div
        style={{
          width: "100%",
          // overflowX: "scroll", // Horizontal scroll
          overflowY: "auto", // Vertical scroll
          maxHeight: "500px", // Set the max height for vertical scroll
        }}
      >
        <table {...getTableProps()} className='linelistTable' style={{ width: "100%" }}>
          <thead>
            {headerGroups.map(headerGroup => (
              <tr {...headerGroup.getHeaderGroupProps()}>
                {headerGroup.headers.map(column => (
                  <th
                    {...column.getHeaderProps()}
                  >
                    {t(column.render('Header'))}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody {...getTableBodyProps()}>
            {page.length > 0 ? (
              page.map((row, i) => {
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
              })

            ) : (
              <tr>
            <td colSpan={columns.length} style={{ textAlign: "center" }}>
              {t("No records found")}
            </td>
          </tr>
            )}
          </tbody>
        </table>
      </div>

    </>
  )
}
export default Table