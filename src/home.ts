import "@fontsource/marcellus/latin-400.css";
import "./styles.css";
import "./studio/kit.css";
import "./home/home.css";
import { mount } from "svelte";
import Home from "./home/Home.svelte";

// The island used to be on this page: its old addresses still lead to it.
const asked = new URLSearchParams(window.location.search);
if (asked.has("island") || asked.has("debug")) window.location.replace(`${import.meta.env.BASE_URL}island/${window.location.search}`);

const target = document.getElementById("home");

if (!target) {
  throw new Error("Missing #home root element");
}

mount(Home, { target });
