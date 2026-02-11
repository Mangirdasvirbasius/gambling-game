import React from "react";
import "../re4.css";
import blood from "../assets/blood.svg";
import silhouette from "../assets/silhouette.svg";

export function RE4Front() {
  return (
    <div className="re4-root" role="main">
      <img src={silhouette} alt="" aria-hidden className="re4-silhouette" />
      <div className="re4-vignette" />
      <div className="re4-fog" aria-hidden />
      <img src={blood} alt="" aria-hidden className="re4-blood" />

      <div className="re4-content">
        <h1 className="re4-title">R E 4</h1>
        <p className="re4-subtitle">Survive the outbreak</p>

        <ul className="re4-menu" role="menu">
          <li>
            <button className="re4-btn">Start Game</button>
          </li>
          <li>
            <button className="re4-btn">Options</button>
          </li>
          <li>
            <button className="re4-btn">Exit</button>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default RE4Front;
