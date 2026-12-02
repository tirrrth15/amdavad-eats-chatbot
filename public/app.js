const form = document.querySelector("#chat-form");
const input = document.querySelector("#chat-input");
const messages = document.querySelector("#messages");
const sendButton = document.querySelector("#send-button");
const history = [];

function addMessage(role, text, restaurants = []) {
  const article = document.createElement("article");
  article.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;

  if (role !== "user") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "A";
    article.append(avatar);
  }

  const content = document.createElement("div");
  content.className = "message-content";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  content.append(paragraph);

  if (restaurants.length) {
    const list = document.createElement("div");
    list.className = "restaurant-list";

    for (const restaurant of restaurants) {
      const card = document.createElement("section");
      card.className = "restaurant-card";
      const name = document.createElement("h3");
      name.textContent = restaurant.name;
      const detail = document.createElement("p");
      detail.textContent = `${restaurant.area} · ${restaurant.cuisines.join(", ")}`;
      const description = document.createElement("p");
      description.textContent = restaurant.description;
      card.append(name, detail, description);

      if (Number.isFinite(restaurant.approxCostForTwoINR)) {
        const price = document.createElement("p");
        price.className = "restaurant-meta";
        price.textContent = `Approx. ₹${restaurant.approxCostForTwoINR} for two; verify current prices.`;
        card.append(price);
      }

      const link = document.createElement("a");
      link.href = restaurant.sourceUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Check restaurant details ↗";
      card.append(link);
      list.append(card);
    }

    content.append(list);
  }

  const time = document.createElement("span");
  time.className = "message-time";
  time.textContent = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date()).toUpperCase();
  content.append(time);
  article.append(content);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
}

async function sendMessage(rawMessage) {
  const message = rawMessage.trim();
  if (!message || sendButton.disabled) return;

  addMessage("user", message);
  history.push({ role: "user", text: message });
  input.value = "";
  sendButton.disabled = true;
  sendButton.querySelector("span:first-child").textContent = "Thinking";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: history.slice(0, -1) }),
    });
    const payload = await response.json();

    if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
    addMessage("assistant", payload.reply, payload.restaurants || []);
    history.push({ role: "model", text: payload.reply });
  } catch (error) {
    addMessage("assistant", error.message || "I couldn’t connect right now. Please try again.");
  } finally {
    sendButton.disabled = false;
    sendButton.querySelector("span:first-child").textContent = "Send";
    input.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(input.value);
});

document.querySelectorAll(".suggestion-chip").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
});
