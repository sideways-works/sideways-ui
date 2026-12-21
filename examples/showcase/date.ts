// piperun-date-picker on messy data, in each theme, language and text
// size: npm run showcase, then open date.html.
import "./fonts";
import {
  type DatePickerLabels,
  formatDay,
  type PiperunDatePicker,
  parseDay,
} from "../../src/date-picker";
import "../../src/index";

// The picker's words in the twelve languages, as an app supplies them.
const words: Record<string, Partial<DatePickerLabels>> = {
  "en-US": {},
  de: {
    choose: "Datum auswählen",
    previous: "Vorheriger Monat",
    next: "Nächster Monat",
    today: "Heute",
    clear: "Leeren",
    close: "Schließen",
  },
  es: {
    choose: "Elegir una fecha",
    previous: "Mes anterior",
    next: "Mes siguiente",
    today: "Hoy",
    clear: "Borrar",
    close: "Cerrar",
  },
  fr: {
    choose: "Choisir une date",
    previous: "Mois précédent",
    next: "Mois suivant",
    today: "Aujourd'hui",
    clear: "Effacer",
    close: "Fermer",
  },
  it: {
    choose: "Scegli una data",
    previous: "Mese precedente",
    next: "Mese successivo",
    today: "Oggi",
    clear: "Cancella",
    close: "Chiudi",
  },
  pt: {
    choose: "Escolher uma data",
    previous: "Mês anterior",
    next: "Próximo mês",
    today: "Hoje",
    clear: "Limpar",
    close: "Fechar",
  },
  pl: {
    choose: "Wybierz datę",
    previous: "Poprzedni miesiąc",
    next: "Następny miesiąc",
    today: "Dzisiaj",
    clear: "Wyczyść",
    close: "Zamknij",
  },
  ru: {
    choose: "Выберите дату",
    previous: "Предыдущий месяц",
    next: "Следующий месяц",
    today: "Сегодня",
    clear: "Очистить",
    close: "Закрыть",
  },
  ja: {
    choose: "日付を選択",
    previous: "前の月",
    next: "次の月",
    today: "今日",
    clear: "クリア",
    close: "閉じる",
  },
  ko: {
    choose: "날짜 선택",
    previous: "이전 달",
    next: "다음 달",
    today: "오늘",
    clear: "지우기",
    close: "닫기",
  },
  zh: {
    choose: "选择日期",
    previous: "上个月",
    next: "下个月",
    today: "今天",
    clear: "清除",
    close: "关闭",
  },
  he: {
    choose: "בחירת תאריך",
    previous: "החודש הקודם",
    next: "החודש הבא",
    today: "היום",
    clear: "ניקוי",
    close: "סגירה",
  },
};
const names: Record<string, string> = {
  "en-US": "English",
  de: "Deutsch",
  es: "Español",
  fr: "Français",
  it: "Italiano",
  pt: "Português",
  pl: "Polski",
  ru: "Русский",
  ja: "日本語",
  ko: "한국어",
  zh: "中文",
  he: "עברית",
};

const root = document.documentElement;
const langs = document.querySelector("#langs");
for (const [code, name] of Object.entries(names)) {
  const o = document.createElement("option");
  o.value = code;
  o.textContent = name;
  o.lang = code;
  if (code === "he") o.dir = "rtl";
  langs?.append(o);
}
const pickers = () => [...document.querySelectorAll("piperun-date-picker")];
const apply = (lang: string) => {
  root.lang = lang;
  root.dir = lang === "he" ? "rtl" : "ltr";
  for (const p of pickers()) p.labels = words[lang] ?? {};
};
const switches = document.querySelector<HTMLFormElement>(".switches");
switches?.addEventListener("change", () => {
  const view = new FormData(switches);
  root.dataset.theme = String(view.get("theme"));
  root.style.fontSize = `${view.get("text")}%`;
  apply(String(view.get("lang")));
});
const params = new URLSearchParams(location.search);
apply(params.get("lang") ?? "en-US");

// "Starts" runs from today to the end of next month.
const now = new Date();
const today = parseDay(
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
);
const starts = document.querySelector<PiperunDatePicker>("#starts");
if (starts && today !== null) {
  starts.min = formatDay(today);
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 2, 0));
  starts.max = end.toISOString().slice(0, 10);
}

const log = document.querySelector("#log");
const form = document.querySelector<HTMLFormElement>("#form");
for (const type of ["input", "change"]) {
  form?.addEventListener(type, (e) => {
    const el = e.target as HTMLElement & { name: string; value: string };
    if (log) log.textContent = `${type} ${el.name || "(no name)"} = "${el.value}"`;
  });
}
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (log) log.textContent = `submit ${new URLSearchParams(new FormData(form) as never)}`;
});
form?.addEventListener("reset", () => {
  if (log) log.textContent = "reset";
});

const dialog = document.querySelector("piperun-dialog");
document.querySelector("#open-dialog")?.addEventListener("click", () => dialog?.show());
