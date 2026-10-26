import axios from "axios";
import { showAlert } from "../components/core/errorhandling";
import { apiUrl, appTranslationsPath, baseUrl } from "./urls";
import { connect } from "react-redux";
import { static_access_token } from "../config/appConfig";
// import AesUtil from "./AESUtil";
// const aesUtil = new AesUtil(256, 1000);

const instance = axios.create({
  baseURL: apiUrl,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
});
//let auth = ''
// instance.interceptors.request.use(function (request) {
//     let paramString = JSON.stringify(request.data),
//         salt = aesUtil.generateSalt(),
//         iv = aesUtil.generateiv(),
//         encryptParam = { _r: aesUtil.encrypt(salt, iv, paramString)};
//     request.data = encryptParam;
//     request.headers['_1'] = salt;
//     request.headers['_2'] = iv;
//     return request;
//   },function(error,response){
//     showAlert();
//     return Promise.reject(error);
//   });
instance.interceptors.request.use(
  (config) => {
    config.headers = {
      Authorization: sessionStorage.getItem("Admin_Authorization"),
    };
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

instance.interceptors.response.use(
  function (response) {
    // Any status code that lie within the range of 2xx cause this function to trigger
    // Do something with response data
    return response;
  },
  function (error) {
    // Any status codes that falls outside the range of 2xx cause this function to trigger
    // Do something with response error
    let { response } = error;
    if (!response?.data?.error) {
      return Promise.resolve(response);
    } else {
      const url = String(error?.config?.url || "");
      // Import Mapping surfaces errors in-page; skip the global swal.
      if (!/importmapping/i.test(url)) {
        showAlert();
      }
      return Promise.reject(error);
    }
  }
);

const mapStateToProps = ({ storeState }) => {
  // console.log(storeState, ">>APi Services");
  return { auth: storeState.userBO.Authorization };
};

export const sendTokenAPI = (param) => {
    let subURL = `save/mfa/user/sendToken`
    let url = `${apiUrl}${subURL}`

   return axios({
        method: 'POST',
        url: `${url}`,
        headers: { Authorization: 'Basic '+static_access_token },
        data: param
    }).then((response => {
        return response.data
    }))
}

export const validateTokenAPI = (param) => {
    let subURL = `save/mfa/user/validate/token`
    let url = `${apiUrl}${subURL}`

   return axios({
        method: 'POST',
        url: `${url}`,
        headers: { Authorization: 'Basic '+static_access_token },
        data: param
    }).then((response => {
        return response.data
    }))
}

export const updatePasswordAPI = (param) => {
    let subURL = `rtmpro/subscribe/updatePassword`
    let url = `${apiUrl}${subURL}`

   return axios({
        method: 'POST',
        url: `${url}`,
        headers: { Authorization: 'Basic '+static_access_token },
        data: param
    }).then((response => {
        return response.data
    }))
}

export const getAppTranslations = (authorization) => {
  return axios({
    method: "GET",
    url: `${apiUrl}${appTranslationsPath}`,
    headers: {
      Authorization: authorization || sessionStorage.getItem("Admin_Authorization"),
      "Cache-Control": "no-cache",
    },
  });
};

export const loginApi = (param) => {
  let subURL =
    "me?fields=:all,organisationUnits[id,name~rename(displayName)],userGroups[id],userCredentials[:all,!user,userRoles[id,name]],userRoles[id,name]";

  return axios({
    method: "GET",
    url: `${apiUrl}${subURL}`,
    headers: { Authorization: param },
    // data: param
  }).then((res) => {
    return res;
  });
};

export const getAPIWithDomain = (subURL,param) => {
   const header = {
      'Cache-Control': 'no-cache',
      Authorization: sessionStorage.getItem("Admin_Authorization"),
      'Content-Security-Policy': 'self',
      'X-Content-Type-Options': 'nosniff',
      'X-XSS-Protection': "1; mode=block"
    }
    return axios({
        method: 'GET',
        url: `${baseUrl}${subURL}`,
        withCredentials: true,
        headers: header
    })
}

export const multipartPostCall = (url, param, config = {}) => {
  const authorizationToken = sessionStorage.getItem("Admin_Authorization");
  return axios({
    method: "POST",
    url: `${apiUrl}${url}`,
    timeout: 0,
    //headers: {...header,...{'Content-Type': 'multipart/form-data' }},
    // headers: {"Admin_Authorization": "Basic Y2RpY2FkbWluQGltb25pdG9ycGx1cy5jb206VGVzdEAxMjM=",'Cache-Control': 'no-cache','Content-Type': 'multipart/form-data', 
    //   headers: {"Admin_Authorization": "Basic Y2RpY3N1cGVyYWRtaW46RHVyZUAyazI1",'Cache-Control': 'no-cache','Content-Type': 'multipart/form-data', 

    //   'Content-Security-Policy': 'self',
    // 'X-Content-Type-Options': 'nosniff',
    // 'X-XSS-Protection': "1; mode=block" },
    headers: {
      Authorization: authorizationToken,
      "Cache-Control": "no-cache",
      "Content-Type": "multipart/form-data",
      "Content-Security-Policy": "self",
      "X-Content-Type-Options": "nosniff",
      "X-XSS-Protection": "1; mode=block"
    },
    data: param,
    ...config,
  });
};

export default connect(mapStateToProps, null)(instance);
