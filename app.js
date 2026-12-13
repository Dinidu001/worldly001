
import {
  auth,
  database,
  ref,
  set,
  get,
  update,
  push,
  onValue,
  runTransaction,
  googleProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  signInWithPopup,
  onAuthStateChanged,
  updateProfile
} from "./firebase.js";

// ==========================================
// WORLDLY GLOBAL SYSTEM
// ==========================================

let currentUser = null;
let authMode = "login";
let allBottles = {};
let selectedBottle = null;
let stopBottleListener = null;
let stopChatListener = null;
let claimingBottle = false;
let currentProfile = {};
let stopDailyListener = null;
let dailyTimer = null;

const DAILY_LIMIT = 3;

const $ = (id) => document.getElementById(id);

function findElement(...ids) {
  return ids.map($).find(Boolean) || null;
}

function showToast(message) {
  const toast = $("toast");

  if (!toast) {
    console.log(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add("active", "show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("active", "show");
  }, 3000);
}

function showAuthMessage(message, isError = true) {
  const element = $("authMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = isError ? "#ff7777" : "#48d6c5";
}

// ==========================================
// AUTH MODAL
// ==========================================

function showAuthModal(mode = "login") {
  authMode = mode;

  const modal = $("authModal");
  if (!modal) return;

  modal.classList.remove("hidden");
  modal.classList.add("active");

  const signup = mode === "signup";

  if ($("modalTitle")) {
    $("modalTitle").textContent =
      signup ? "Create Account" : "Welcome Back";
  }

  if ($("modalSubtitle")) {
    $("modalSubtitle").textContent =
      signup
        ? "Join the Worldly community"
        : "Login to your Worldly account";
  }

  if ($("submitBtn")) {
    $("submitBtn").textContent =
      signup ? "Create Account" : "Login";
  }

  if ($("nameLabel")) {
    $("nameLabel").style.display = signup ? "block" : "none";
  }

  if ($("nameInput")) {
    $("nameInput").style.display = signup ? "block" : "none";
    $("nameInput").required = signup;
  }

  $("signupTab")?.classList.toggle("active", signup);
  $("loginTab")?.classList.toggle("active", !signup);

  if ($("authMessage")) {
    $("authMessage").textContent = "";
  }
}

function closeAuthModal() {
  const modal = $("authModal");
  if (!modal) return;

  modal.classList.remove("active");
  modal.classList.add("hidden");
}

$("modalClose")?.addEventListener("click", closeAuthModal);
$("modalBackdrop")?.addEventListener("click", closeAuthModal);

$("loginTab")?.addEventListener("click", () => {
  showAuthModal("login");
});

$("signupTab")?.addEventListener("click", () => {
  showAuthModal("signup");
});

// ==========================================
// AVATAR SETTINGS
// ==========================================

const avatarCreator = $("avatarCreator");

const avatarSettings = {
  name: "Worldly User",
  skin: "medium",
  hair: "black",
  outfit: "purple"
};

// ==========================================
// PUBLIC PROFILE SYNC
// ==========================================

async function syncPublicProfile(
  profile = currentProfile,
  avatar = avatarSettings
) {
  if (!currentUser) return;

  const publicData = {
    name:
      profile.name ||
      currentUser.displayName ||
      "Worldly User",

    photoURL:
      profile.photoURL ||
      currentUser.photoURL ||
      "",

    country: profile.country || "",
    bio: profile.bio || "",
    interests: profile.interests || "",

    avatar: {
      name: avatar.name || "Worldly User",
      skin: avatar.skin || "medium",
      hair: avatar.hair || "black",
      outfit: avatar.outfit || "purple"
    },

    updatedAt: Date.now()
  };

  await set(
    ref(database, `publicProfiles/${currentUser.uid}`),
    publicData
  );
}

// ==========================================
// AUTHENTICATION
// ==========================================

$("authForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("emailInput")?.value.trim();
  const password = $("passwordInput")?.value;
  const name = $("nameInput")?.value.trim();

  const button = $("submitBtn");

  if (!email || !password) {
    showAuthMessage("Please enter your email and password.");
    return;
  }

  if (authMode === "signup" && !name) {
    showAuthMessage("Please enter your name.");
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = "Please wait...";
  }

  try {
    if (authMode === "signup") {
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await updateProfile(result.user, {
        displayName: name
      });

      const profile = {
        name,
        email,
        country: "",
        bio: "",
        interests: "",
        photoURL: ""
      };

      currentProfile = profile;

      await set(
        ref(database, `users/${result.user.uid}/profile`),
        profile
      );

      await syncPublicProfile(profile, avatarSettings);
    } else {
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
    }

    closeAuthModal();
    showToast("Welcome to Worldly!");
  } catch (error) {
    console.error("Authentication error:", error);
    showAuthMessage(error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent =
        authMode === "signup" ? "Create Account" : "Login";
    }
  }
});

$("googleBtn")?.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, googleProvider);
    closeAuthModal();
    showToast("Google login successful!");
  } catch (error) {
    console.error("Google login error:", error);
    showAuthMessage(error.message);
  }
});

async function logoutUser() {
  try {
    await signOut(auth);
    showToast("Logged out successfully!");
  } catch (error) {
    console.error(error);
    showToast("Logout failed.");
  }
}

$("logoutBtn")?.addEventListener("click", logoutUser);
$("signOutBtn")?.addEventListener("click", logoutUser);

findElement("loginBtn", "navLogin")?.addEventListener(
  "click",
  () => showAuthModal("login")
);

findElement("signupBtn", "navSignup")?.addEventListener(
  "click",
  () => showAuthModal("signup")
);

$("heroJoin")?.addEventListener("click", () => {
  showAuthModal("signup");
});

$("bottomJoin")?.addEventListener("click", () => {
  showAuthModal("signup");
});

$("enterIslandBtn")?.addEventListener("click", () => {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  $("islandGame")?.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
});

// ==========================================
// PROFILE SYSTEM
// ==========================================

async function loadUserProfile() {
  if (!currentUser) return;

  try {
    const snapshot = await get(
      ref(database, `users/${currentUser.uid}/profile`)
    );

    currentProfile = snapshot.exists()
      ? snapshot.val()
      : {};

    const profile = currentProfile;

    const name =
      profile.name ||
      currentUser.displayName ||
      "Worldly User";

    if ($("profileDisplayName")) {
      $("profileDisplayName").textContent = name;
    }

    if ($("profileDisplayCountry")) {
      $("profileDisplayCountry").textContent =
        profile.country || "Country not set";
    }

    if ($("profileDisplayBio")) {
      $("profileDisplayBio").textContent =
        profile.bio || "No bio added yet.";
    }

    if ($("profileDisplayInterests")) {
      $("profileDisplayInterests").textContent =
        profile.interests || "No interests added yet.";
    }

    if ($("profileName")) {
      $("profileName").value = name;
    }

    if ($("profileCountry")) {
      $("profileCountry").value = profile.country || "";
    }

    if ($("profileBio")) {
      $("profileBio").value = profile.bio || "";
    }

    if ($("profileInterests")) {
      $("profileInterests").value = profile.interests || "";
    }

    if ($("profilePhotoURL")) {
      $("profilePhotoURL").value = profile.photoURL || "";
    }

    const photo = profile.photoURL || currentUser.photoURL;

    if (photo && $("profilePhoto")) {
      $("profilePhoto").src = photo;
    }

    await syncPublicProfile(profile, avatarSettings);
  } catch (error) {
    console.error("Profile loading error:", error);
  }
}

// Profile photo preview

$("profilePhotoFile")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showToast("Please select an image.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showToast("Image must be smaller than 5 MB.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const img = new Image();

    img.onload = () => {
      // Crop to a square and shrink to 160px so it can live in the database
      const size = 160;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;

      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;

      canvas.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, size, size);

      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);

      if ($("profilePhotoURL")) $("profilePhotoURL").value = dataUrl;

      if ($("profilePhotoPreview")) {
        $("profilePhotoPreview").src = dataUrl;
        $("profilePhotoPreview").classList.remove("hidden");
      }

      showToast("Photo ready. Press Save Profile to keep it.");
    };

    img.onerror = () => showToast("Could not read that image.");
    img.src = reader.result;
  };

  reader.readAsDataURL(file);
});

$("profileForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  const profile = {
    name: $("profileName")?.value.trim() || "Worldly User",
    email: currentUser.email || "",
    country: $("profileCountry")?.value.trim() || "",
    bio: $("profileBio")?.value.trim() || "",
    interests: $("profileInterests")?.value.trim() || "",
    photoURL: $("profilePhotoURL")?.value.trim() || ""
  };

  try {
    await update(
      ref(database, `users/${currentUser.uid}/profile`),
      profile
    );

    if (profile.name !== currentUser.displayName) {
      await updateProfile(currentUser, {
        displayName: profile.name
      });
    }

    currentProfile = profile;

    await syncPublicProfile(profile, avatarSettings);

    if ($("profileMessage")) {
      $("profileMessage").textContent =
        "Profile saved successfully!";
    }

    showToast("Profile updated!");
  } catch (error) {
    console.error("Profile save error:", error);

    if ($("profileMessage")) {
      $("profileMessage").textContent =
        "Could not save: " + error.message;
    }
  }
});

// ==========================================
// AVATAR SYSTEM
// ==========================================

async function loadSavedAvatar() {
  if (!currentUser) return;

  try {
    const snapshot = await get(
      ref(database, `users/${currentUser.uid}/avatar`)
    );

    if (snapshot.exists()) {
      Object.assign(avatarSettings, snapshot.val());
    }

    if ($("avatarName")) {
      $("avatarName").textContent = avatarSettings.name;
    }

    window.dispatchEvent(
      new CustomEvent("worldly:avatar-update", {
        detail: { ...avatarSettings }
      })
    );

    await syncPublicProfile(currentProfile, avatarSettings);
  } catch (error) {
    console.error("Avatar loading error:", error);
  }
}

function openAvatarCreator() {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  avatarCreator?.classList.add("active");

  if ($("avatarNameInput")) {
    $("avatarNameInput").value = avatarSettings.name;
  }

  if ($("avatarSkin")) {
    $("avatarSkin").value = avatarSettings.skin;
  }

  if ($("avatarHair")) {
    $("avatarHair").value = avatarSettings.hair;
  }

  if ($("avatarOutfit")) {
    $("avatarOutfit").value = avatarSettings.outfit;
  }
}

$("avatarCustomizeBtn")?.addEventListener(
  "click",
  openAvatarCreator
);

$("closeAvatarCreator")?.addEventListener("click", () => {
  avatarCreator?.classList.remove("active");
});

$("saveAvatarBtn")?.addEventListener("click", async () => {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  avatarSettings.name =
    $("avatarNameInput")?.value.trim() || "Worldly User";

  avatarSettings.skin = $("avatarSkin")?.value || "medium";
  avatarSettings.hair = $("avatarHair")?.value || "black";
  avatarSettings.outfit = $("avatarOutfit")?.value || "purple";

  try {
    await set(
      ref(database, `users/${currentUser.uid}/avatar`),
      avatarSettings
    );

    await syncPublicProfile(currentProfile, avatarSettings);

    if ($("avatarName")) {
      $("avatarName").textContent = avatarSettings.name;
    }

    window.dispatchEvent(
      new CustomEvent("worldly:avatar-update", {
        detail: { ...avatarSettings }
      })
    );

    avatarCreator?.classList.remove("active");
    showToast("Avatar saved!");
  } catch (error) {
    console.error("Avatar save error:", error);
    showToast("Could not save avatar: " + error.message);
  }
});

// ==========================================
// BOTTLE SYSTEM
// ==========================================

function todayKey() {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD (local day)
}

function updateBottleCount(left) {
  const el = $("bottleCount");
  if (el) el.textContent = `${left} bottle${left === 1 ? "" : "s"} left today`;
}

function stopDaily() {
  if (stopDailyListener) stopDailyListener();
  stopDailyListener = null;
  clearInterval(dailyTimer);
}

function startDailyListener() {
  stopDaily();
  if (!currentUser) return;

  const key = todayKey();

  stopDailyListener = onValue(
    ref(database, `users/${currentUser.uid}/daily/${key}`),
    (snap) => {
      updateBottleCount(Math.max(0, DAILY_LIMIT - (snap.val() || 0)));
    }
  );

  // New day started -> reset the counter display
  dailyTimer = setInterval(() => {
    if (currentUser && key !== todayKey()) startDailyListener();
  }, 60000);
}

function startBottleListener() {
  if (stopBottleListener) {
    stopBottleListener();
  }

  stopBottleListener = onValue(
    ref(database, "bottles"),
    (snapshot) => {
      allBottles = snapshot.exists()
        ? snapshot.val()
        : {};

      const availableBottles = Object.entries(allBottles)
        .filter(([id, bottle]) => bottle && bottle.status === "available")
        .map(([id, bottle]) => ({
          id,
          ...bottle,
          mine: bottle.senderId === currentUser?.uid
        }));

      window.dispatchEvent(
        new CustomEvent("worldly:bottles-update", {
          detail: availableBottles
        })
      );

      renderBottleInbox(availableBottles.filter((b) => !b.mine));
    },
    (error) => {
      console.error("Bottle listener error:", error);
      showToast("Could not load bottles. Check Firebase Rules.");
    }
  );
}

// ==========================================
// BOTTLE INBOX
// ==========================================

function renderBottleInbox(bottles) {
  const container = $("foundBottles");
  if (!container) return;

  container.replaceChildren();

  const availableHeading = document.createElement("h3");
  availableHeading.textContent = "Messages from the Ocean";
  container.appendChild(availableHeading);

  if (!bottles.length) {
    const empty = document.createElement("p");
    empty.className = "empty-bottles";
    empty.textContent =
      "The ocean is quiet. No new bottles have arrived yet.";

    container.appendChild(empty);
  } else {
    bottles.forEach((bottle) => {
      const card = document.createElement("div");
      card.className = "found-bottle-card";

      const title = document.createElement("h3");
      title.textContent = "A message in a bottle";

      const sender = document.createElement("p");
      sender.textContent =
        `From: ${bottle.senderName || "A Worldly traveler"}`;

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Claim Bottle";

      button.addEventListener("click", () => {
        claimBottle(bottle.id);
      });

      card.append(title, sender, button);
      container.appendChild(card);
    });
  }

  // Conversations: bottles I sent that were found + bottles I found

  const uid = currentUser?.uid;

  const conversations = Object.entries(allBottles)
    .filter(([id, b]) =>
      b && b.status === "claimed" &&
      (b.senderId === uid || b.claimedBy === uid)
    )
    .map(([id, b]) => ({ id, ...b }))
    .sort((a, b) => (b.claimedAt || 0) - (a.claimedAt || 0));

  const heading = document.createElement("h3");
  heading.textContent = "Your Conversations";
  container.appendChild(heading);

  if (!conversations.length) {
    const empty = document.createElement("p");
    empty.className = "empty-bottles";
    empty.textContent =
      "Bottles you send or find will turn into conversations here.";
    container.appendChild(empty);
    return;
  }

  conversations.forEach((bottle) => {
    const iSent = bottle.senderId === uid;

    const card = document.createElement("div");
    card.className = "found-bottle-card";

    const title = document.createElement("h3");
    title.textContent = iSent
      ? "Someone found your bottle!"
      : "You found a bottle";

    const who = document.createElement("p");
    who.textContent = iSent
      ? `Found by: ${bottle.claimedByName || "A Worldly traveler"}`
      : `From: ${bottle.senderName || "A Worldly traveler"}`;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Open Conversation";

    button.addEventListener("click", async () => {
      try {
        const snap = await get(
          ref(database, `bottleMessages/${bottle.id}`)
        );

        openPrivateChat({
          ...bottle,
          message: snap.exists() ? snap.val().message || "" : ""
        });
      } catch (error) {
        console.error("Could not open conversation:", error);
        showToast("Could not open conversation.");
      }
    });

    card.append(title, who, button);
    container.appendChild(card);
  });
}

// ==========================================
// CLAIM BOTTLE
// ==========================================

async function claimBottle(bottleId) {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  if (claimingBottle) return;

  if (allBottles[bottleId]?.senderId === currentUser.uid) {
    showToast("This is your own bottle. Wait for someone to find it!");
    return;
  }

  claimingBottle = true;

  try {
    const bottleRef = ref(
      database,
      `bottles/${bottleId}`
    );

    const result = await runTransaction(
      bottleRef,
      (bottle) => {
        // null = not cached locally yet; Firebase retries with real data
        if (bottle === null) return null;

        if (bottle.status !== "available") return;

        if (bottle.senderId === currentUser.uid) return;

        bottle.status = "claimed";
        bottle.claimedBy = currentUser.uid;
        bottle.claimedByName =
          currentUser.displayName || "Worldly User";
        bottle.claimedAt = Date.now();

        return bottle;
      }
    );

    if (!result.committed || !result.snapshot.exists()) {
      showToast("This bottle has already been claimed.");
      return;
    }

    const claimedData = result.snapshot.val();

    const messageSnapshot = await get(
      ref(database, `bottleMessages/${bottleId}`)
    );

    if (!messageSnapshot.exists()) {
      throw new Error(
        "Message not found. Check message permissions."
      );
    }

    const privateData = messageSnapshot.val();

    selectedBottle = {
      id: bottleId,
      ...claimedData,
      message: privateData.message || ""
    };

    openFoundMessage(selectedBottle);
    showToast("You found a message!");
  } catch (error) {
    console.error("Bottle claim error:", error);
    showToast("Could not claim bottle: " + error.message);
  } finally {
    claimingBottle = false;
  }
}

window.addEventListener(
  "worldly:bottle-selected",
  (event) => {
    const bottleId = event.detail?.bottleId;
    if (bottleId) claimBottle(bottleId);
  }
);

// ==========================================
// FOUND MESSAGE
// ==========================================

function openFoundMessage(bottle) {
  selectedBottle = bottle;

  if ($("foundMessageText")) {
    $("foundMessageText").textContent =
      bottle.message || "This bottle contains an empty message.";
  }

  $("messageModal")?.classList.add("active");
}

$("closeMessageModal")?.addEventListener("click", () => {
  $("messageModal")?.classList.remove("active");
});

// ==========================================
// PRIVATE CHAT SYSTEM
// ==========================================

function stopCurrentChatListener() {
  if (stopChatListener) {
    stopChatListener();
    stopChatListener = null;
  }
}

function openPrivateChat(bottle) {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  if (!bottle || !bottle.id) {
    showToast("Conversation not found.");
    return;
  }

  const isSender = bottle.senderId === currentUser.uid;
  const isFinder = bottle.claimedBy === currentUser.uid;

  if (!isSender && !isFinder) {
    showToast("You are not allowed to open this conversation.");
    return;
  }

  if (!bottle.claimedBy) {
    showToast("This bottle has not been claimed yet.");
    return;
  }

  selectedBottle = bottle;

  const partnerName = isSender
    ? bottle.claimedByName || "Worldly Finder"
    : bottle.senderName || "Worldly Traveler";

  if ($("chatPartnerName")) {
    $("chatPartnerName").textContent = partnerName;
  }

  if ($("chatStatus")) {
    $("chatStatus").textContent = "Private conversation";
  }

  $("messageModal")?.classList.remove("active");

  const chat = $("privateChat");

  if (chat) {
    chat.classList.add("active");
    chat.classList.remove("hidden");
  }

  startChatListener(bottle.id);
  loadChatPartner(isSender ? bottle.claimedBy : bottle.senderId);
}

async function loadChatPartner(uid) {
  if (!uid) return;

  try {
    const snap = await get(ref(database, `publicProfiles/${uid}`));
    if (!snap.exists()) return;

    const p = snap.val();

    if (p.photoURL && $("chatPartnerPhoto")) {
      $("chatPartnerPhoto").src = p.photoURL;
    }

    if (p.name && $("chatPartnerName")) {
      $("chatPartnerName").textContent = p.name;
    }

    if ($("chatStatus")) {
      $("chatStatus").textContent = p.country
        ? `From ${p.country}`
        : "Private conversation";
    }
  } catch (error) {
    console.warn("Could not load chat partner:", error);
  }
}

function startChatListener(bottleId) {
  stopCurrentChatListener();

  const messagesContainer = $("chatMessages");

  if (messagesContainer) {
    messagesContainer.replaceChildren();

    const loading = document.createElement("p");
    loading.textContent = "Loading conversation...";
    messagesContainer.appendChild(loading);
  }

  const messagesRef = ref(
    database,
    `chats/${bottleId}/messages`
  );

  stopChatListener = onValue(
    messagesRef,
    (snapshot) => {
      if (!messagesContainer) return;

      messagesContainer.replaceChildren();

      if (selectedBottle?.message) {
        const note = document.createElement("div");
        note.className = "chat-bottle-note";
        note.textContent = "🍾 " + selectedBottle.message;
        messagesContainer.appendChild(note);
      }

      if (!snapshot.exists()) {
        const empty = document.createElement("p");
        empty.className = "empty-chat";
        empty.textContent =
          "This is the beginning of your conversation. Say hello!";

        messagesContainer.appendChild(empty);
        return;
      }

      const messages = Object.entries(snapshot.val())
        .map(([id, message]) => ({
          id,
          ...message
        }))
        .sort((a, b) =>
          (a.createdAt || 0) - (b.createdAt || 0)
        );

      messages.forEach((message) => {
        const mine = message.senderId === currentUser?.uid;

        const bubble = document.createElement("div");
        bubble.className = mine
          ? "chat-message sent"
          : "chat-message received";

        const text = document.createElement("p");
        text.textContent = message.text || "";

        const time = document.createElement("small");

        time.textContent = message.createdAt
          ? new Date(message.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit"
            })
          : "";

        bubble.append(text, time);
        messagesContainer.appendChild(bubble);
      });

      messagesContainer.scrollTop =
        messagesContainer.scrollHeight;
    },
    (error) => {
      console.error("Chat listener error:", error);

      if ($("chatStatus")) {
        $("chatStatus").textContent =
          "Could not load messages. Check your connection.";
      }
    }
  );
}

// Send private message

$("chatForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser || !selectedBottle) {
    showToast("Please open a conversation first.");
    return;
  }

  const input = $("chatInput");
  const button = $("sendChatBtn");

  const messageText = input?.value.trim() || "";

  if (!messageText) return;

  if (messageText.length > 1000) {
    showToast("Message must be under 1000 characters.");
    return;
  }

  const bottle = selectedBottle;

  const isSender = bottle.senderId === currentUser.uid;
  const isFinder = bottle.claimedBy === currentUser.uid;

  if (!isSender && !isFinder) {
    showToast("You cannot send messages in this conversation.");
    return;
  }

  if (button) {
    button.disabled = true;
  }

  try {
    const messagesRef = ref(
      database,
      `chats/${bottle.id}/messages`
    );

    const newMessageRef = push(messagesRef);

    await set(newMessageRef, {
      senderId: currentUser.uid,
      text: messageText,
      createdAt: Date.now()
    });

    if (input) {
      input.value = "";
      input.focus();
    }
  } catch (error) {
    console.error("Chat send error:", error);
    showToast("Message could not be sent: " + error.message);
  } finally {
    if (button) {
      button.disabled = false;
    }
  }
});

// Reply button in found message modal

$("replyMessageBtn")?.addEventListener("click", () => {
  if (!selectedBottle) {
    showToast("Please select a bottle first.");
    return;
  }

  openPrivateChat(selectedBottle);
});

// Close chat

function closePrivateChat() {
  stopCurrentChatListener();

  $("privateChat")?.classList.remove("active");

  selectedBottle = null;
}

$("closeChatBtn")?.addEventListener(
  "click",
  closePrivateChat
);

// ==========================================
// BOTTLE COMPOSER
// ==========================================

const bottleComposer = $("bottleComposer");

$("writeBottleBtn")?.addEventListener("click", () => {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  bottleComposer?.classList.add("active");
  $("bottleMessage")?.focus();
});

$("closeBottleComposer")?.addEventListener("click", () => {
  bottleComposer?.classList.remove("active");
});

$("bottleMessage")?.addEventListener("input", () => {
  const message = $("bottleMessage").value;

  if ($("bottlePaper")) {
    $("bottlePaper").textContent =
      message || "Your message will appear here...";
  }

  if ($("messageCharCount")) {
    $("messageCharCount").textContent =
      `${message.length}/250`;
  }
});

// ==========================================
// THROW BOTTLE
// ==========================================

function setBottleStatus(text) {
  if ($("bottleStatus")) $("bottleStatus").textContent = text;
}

$("throwBottleBtn")?.addEventListener("click", async () => {
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  const message = $("bottleMessage")?.value.trim() || "";

  if (!message) return setBottleStatus("Please write a message first.");
  if (message.length > 250) return setBottleStatus("Message must be under 250 characters.");

  const button = $("throwBottleBtn");
  if (!button) return;

  button.disabled = true;
  setBottleStatus("Sending your bottle into the ocean...");

  const counterRef = ref(
    database,
    `users/${currentUser.uid}/daily/${todayKey()}`
  );

  let reserved = false;
  let bottleId = null;

  try {
    // 1) Reserve one of today's 3 bottles
    const reservation = await runTransaction(counterRef, (used) => {
      used = used || 0;
      if (used >= DAILY_LIMIT) return; // abort
      return used + 1;
    });

    if (!reservation.committed) {
      setBottleStatus("You have used all 3 bottles today. Come back tomorrow!");
      return;
    }

    reserved = true;

    // 2) Create the bottle
    const newBottleRef = push(ref(database, "bottles"));
    bottleId = newBottleRef.key;

    const senderName = currentUser.displayName || "Worldly User";

    // Show the throw animation right away
    window.dispatchEvent(
      new CustomEvent("worldly:throw-bottle", {
        detail: { id: bottleId, message, senderId: currentUser.uid, senderName }
      })
    );

    const updates = {};

    updates[`bottles/${bottleId}`] = {
      senderId: currentUser.uid,
      senderName,
      createdAt: Date.now(),
      status: "available"
    };

    updates[`bottleMessages/${bottleId}`] = {
      message,
      senderId: currentUser.uid
    };

    await update(ref(database), updates);

    if ($("bottleMessage")) $("bottleMessage").value = "";
    if ($("bottlePaper")) $("bottlePaper").textContent = "Your message will appear here...";
    if ($("messageCharCount")) $("messageCharCount").textContent = "0/250";

    setBottleStatus("Your bottle is travelling across the ocean!");
    showToast("Your bottle has been sent!");

    setTimeout(() => {
      bottleComposer?.classList.remove("active");
      setBottleStatus("");
    }, 1500);
  } catch (error) {
    console.error("Bottle sending error:", error);

    if (bottleId) {
      window.dispatchEvent(
        new CustomEvent("worldly:throw-failed", { detail: { id: bottleId } })
      );
    }

    // Give the reserved bottle back
    if (reserved) {
      try {
        await runTransaction(counterRef, (used) => Math.max(0, (used || 1) - 1));
      } catch (refundError) {
        console.warn("Could not refund bottle:", refundError);
      }
    }

    setBottleStatus("Bottle could not be sent: " + error.message);
    showToast("Bottle sending failed.");
  } finally {
    button.disabled = false;
  }
});

// ==========================================
// AUTH STATE
// ==========================================

onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  const loggedIn = !!user;

  if (!loggedIn) {
    stopCurrentChatListener();

    if (stopBottleListener) {
      stopBottleListener();
      stopBottleListener = null;
    }

    $("privateChat")?.classList.remove("active");
    $("messageModal")?.classList.remove("active");

    allBottles = {};
    selectedBottle = null;
    currentProfile = {};

    stopDaily();
    updateBottleCount(DAILY_LIMIT);
    renderBottleInbox([]);

    window.dispatchEvent(
      new CustomEvent("worldly:bottles-update", {
        detail: []
      })
    );

    closeAuthModal();
  }

  window.worldlyState = { ready: true, loggedIn };

  window.dispatchEvent(
    new CustomEvent("worldly:auth-state", { detail: { loggedIn } })
  );

  findElement("loginBtn", "navLogin")
    ?.classList.toggle("hidden", loggedIn);

  findElement("signupBtn", "navSignup")
    ?.classList.toggle("hidden", loggedIn);

  $("logoutBtn")?.classList.toggle("hidden", !loggedIn);
  $("signOutBtn")?.classList.toggle("hidden", !loggedIn);
  $("profileSection")?.classList.toggle("hidden", !loggedIn);

  if (loggedIn) {
    if ($("welcomeUser")) {
      $("welcomeUser").textContent =
        user.displayName || "Worldly User";
    }

    await loadUserProfile();
    await loadSavedAvatar();

    startDailyListener();
    startBottleListener();
  }
});

// ==========================================
// NAVIGATION
// ==========================================

document.querySelectorAll("[data-scroll]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = $(button.dataset.scroll);

    target?.scrollIntoView({
      behavior: "smooth"
    });
  });
});

// ==========================================
// WORLDLY READY
// ==========================================

console.log("Worldly Secure System Initialized!");
