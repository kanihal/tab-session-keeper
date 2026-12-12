import React, { useEffect } from "react";
import browser from "webextension-polyfill";
import "../styles/SearchBar.scss";
import "../styles/InputForm.scss";
import SearchIcon from "../icons/search.svg";
import PlusIcon from "../icons/plus.svg";

export default ({ value, changeSearchWord, searchBarRef }) => {
  useEffect(() => {
    searchBarRef.current?.focus();
  }, []);
  return (
    <div id="searchBar">
      <div className="searchIcon">
        <SearchIcon />
      </div>
      <div className="inputForm">
        <input
          type="search"
          value={value}
          ref={searchBarRef}
          spellCheck={false}
          aria-label={browser.i18n.getMessage("searchBarPlaceholder")}
          placeholder={browser.i18n.getMessage("searchBarPlaceholder")}
          onChange={event => changeSearchWord(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter") {
              changeSearchWord(value, true);
              event.preventDefault();
            }
            if (event.key === "Escape") {
              changeSearchWord("");
              event.stopPropagation();
            }
          }}
        />
      </div>
      {value && (
        <button
          className="clearButton"
          onClick={() => {
            changeSearchWord("");
            searchBarRef.current?.focus();
          }}
          title={browser.i18n.getMessage("clearSearch")}
        >
          <PlusIcon />
        </button>
      )}
    </div>
  );
};
