import React, { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
//import logo from "./logo.svg";
import "./App.css";
import Header from "./components/Header";
import LoginHeader from "./components/LoginHeader";
//import RouteWithSubRoutes from "./router/RouteWithSubRoutes";
import LoginRoutes from "./router/LoginRoutes";
import indexRoutes from "./router/IndexRoutes";
import DashboardRoutes from "./router/DashboardRoutes";
import Protected from "./router/Protected";
import { ToastContainer } from "react-toastify";
import { withTranslation } from 'react-i18next';
import { applyTranslations } from "./i18n";
import { getAppTranslations } from "./services";

const loading = <div className="loading"></div>;

const App = () => {
  const [loggedIn, setLoggedIn] = useState(
    sessionStorage.getItem("Admin_Authorization") ? true : false
  );

  const updateLoggedInStatus = () => {
    setLoggedIn(true);
  };

  const updateLogOutStatus = () => {
    setLoggedIn(false);
  };

  useEffect(() => {
    if (!sessionStorage.getItem("Admin_Authorization")) return;
    getAppTranslations()
      .then((res) => {
        if (res && res.data) {
          applyTranslations(res.data);
        }
      })
      .catch((error) => {
        console.error("Unable to refresh translations", error);
      });
  }, []);

  //console.log(indexRoutes);

  const aIndexRoutes = DashboardRoutes.map((prop, key) => {
    return <Route
      exact
      path={prop.path}
      element={
        <Protected isLoggedIn={loggedIn}>
          <prop.component />
        </Protected>
      } key={key} />;
  });
  //console.log(aIndexRoutes);

  const aLoginRoutes = LoginRoutes.map((prop, key) => {
    return (
      <Route
        path={prop.path}
        key={key}
        element={<prop.element onSuccess={updateLoggedInStatus} />}
      />
    );
  });

  return (
    <>
    <ToastContainer
        position="bottom-right"
        autoClose={2000}
        hideProgressBar={false}
        closeOnClick
        pauseOnHover
      />
      <BrowserRouter basename="/cdicdashboardv2">
        {loggedIn ? <Header onSuccess={updateLogOutStatus} /> : null}
        <React.Suspense fallback={loading}>
          <Routes>
            {
              /* {LoginRoutes.map((route, i) => (
                  <RouteWithSubRoutes key={i} {...route} />
              ))} */
              //console.log(aIndexRoutes)
            }
            {loggedIn ? aIndexRoutes : aLoginRoutes}
          </Routes>
        </React.Suspense>
      </BrowserRouter>
    </>
  );
};

export default (withTranslation()(App));
