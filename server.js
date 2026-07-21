const crypto = require("crypto");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const SEED_PATH = path.join(DATA_DIR, "seed.json");
const DB_PATH = path.join(DATA_DIR, "db.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const SESSION_COOKIE = "timeoff_portal_session";
const HASH_ITERATIONS = 100000;
const HASH_KEY_LENGTH = 64;
const HASH_DIGEST = "sha512";
const HOURS_PER_DAY = 8;
const sessions = new Map();
const APP_ROUTES = new Set(["/", "/login", "/signup", "/dashboard"]);

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const seed = readJson(SEED_PATH);
  if (!fs.existsSync(DB_PATH)) {
    writeJson(DB_PATH, seed);
    return;
  }

  const db = readJson(DB_PATH);
  let changed = false;
  const seedUsersById = new Map(seed.users.map((user) => [user.id, user]));
  const existingIds = new Set();

  db.users = db.users.map((user) => {
    existingIds.add(user.id);
    const seedUser = seedUsersById.get(user.id);
    if (!seedUser) {
      return user;
    }

    // Seeded identity fields should stay in sync with seed updates, while
    // request history and any extra fields in db.json remain intact.
    const merged = { ...user, ...seedUser };
    if (JSON.stringify(merged) !== JSON.stringify(user)) {
      changed = true;
    }

    return merged;
  });

  for (const seedUser of seed.users) {
    if (!existingIds.has(seedUser.id)) {
      db.users.push(seedUser);
      changed = true;
    }
  }

  if (changed) {
    writeJson(DB_PATH, db);
  }
}

function readDb() {
  ensureDatabase();
  return readJson(DB_PATH);
}

function writeDb(db) {
  writeJson(DB_PATH, db);
}

function sendJson(res, statusCode, body, extraHeaders = {}) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders
  });
  res.end(JSON.stringify(body));
}

function sendError(res, statusCode, message, code = "REQUEST_ERROR", extraHeaders = {}) {
  sendJson(
    res,
    statusCode,
    {
      error: message,
      code
    },
    extraHeaders
  );
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("The request body must be valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) {
    return {};
  }

  return header.split(";").reduce((cookies, part) => {
    const [rawName, ...rawValue] = part.trim().split("=");
    if (!rawName) {
      return cookies;
    }

    cookies[rawName] = decodeURIComponent(rawValue.join("="));
    return cookies;
  }, {});
}

function sessionCookieValue(token, maxAgeSeconds = 60 * 60 * 12) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function expiredSessionCookieValue() {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

function parseIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function parseLocalDateTime(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function extractDateParts(dateTimeValue) {
  return {
    date: dateTimeValue.slice(0, 10),
    time: dateTimeValue.slice(11, 16)
  };
}

function timeToMinutes(value) {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return hours * 60 + minutes;
}

function formatTimeLabel(value) {
  const minutes = timeToMinutes(value);
  if (minutes === null) {
    return null;
  }

  const hours24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const suffix = hours24 >= 12 ? "p.m." : "a.m.";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function businessDaysBetween(startDate, endDate) {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start || !end || end < start) {
    return 0;
  }

  const cursor = new Date(start);
  let days = 0;

  while (cursor <= end) {
    const dayOfWeek = cursor.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      days += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

function getUser(db, userId) {
  return db.users.find((user) => user.id === userId) || null;
}

function findUserByEmail(db, email) {
  return (
    db.users.find(
      (user) =>
        typeof user.email === "string" &&
        user.email.toLowerCase() === String(email || "").trim().toLowerCase()
    ) || null
  );
}

function sanitizeUser(user) {
  if (!user) {
    return null;
  }

  const { passwordHash, passwordSalt, ...safeUser } = user;
  return safeUser;
}

function getRequestType(db, typeId) {
  return db.requestTypes.find((type) => type.id === typeId) || null;
}

function isSickTypeId(typeId) {
  return typeId === "sick";
}

function nextUserId(db) {
  const numericIds = db.users
    .map((user) => Number(String(user.id).replace(/\D/g, "")))
    .filter((value) => Number.isFinite(value));

  const next = numericIds.length ? Math.max(...numericIds) + 1 : 100;
  return `u-${next}`;
}

function nextRequestId(db) {
  const numericIds = db.requests
    .map((request) => Number(String(request.id).replace(/\D/g, "")))
    .filter((value) => Number.isFinite(value));

  const next = numericIds.length ? Math.max(...numericIds) + 1 : 1001;
  return `REQ-${next}`;
}

function hashPassword(password, salt) {
  return crypto
    .pbkdf2Sync(password, salt, HASH_ITERATIONS, HASH_KEY_LENGTH, HASH_DIGEST)
    .toString("hex");
}

function createPasswordRecord(password) {
  const passwordSalt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashPassword(password, passwordSalt);
  return {
    passwordSalt,
    passwordHash
  };
}

function verifyPassword(user, candidatePassword) {
  if (!user?.passwordSalt || !user?.passwordHash) {
    return false;
  }

  const candidateHash = hashPassword(candidatePassword, user.passwordSalt);
  const left = Buffer.from(candidateHash, "hex");
  const right = Buffer.from(user.passwordHash, "hex");

  if (left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

function createSession(userId) {
  const token = crypto.randomUUID();
  sessions.set(token, {
    userId,
    createdAt: Date.now()
  });
  return token;
}

function getSessionUser(req, db) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) {
    return null;
  }

  const session = sessions.get(token);
  if (!session) {
    return null;
  }

  return getUser(db, session.userId);
}

function clearSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    sessions.delete(token);
  }
}

function businessDaysLabel(days) {
  return `${days} day${Number(days) === 1 ? "" : "s"}`;
}

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function requestHoursPerDay(request) {
  const raw = Number(request?.hoursPerDay);
  if (Number.isFinite(raw) && raw > 0) {
    return raw;
  }

  return HOURS_PER_DAY;
}

function requestHours(request) {
  const raw = Number(request?.hours);
  if (Number.isFinite(raw) && raw > 0) {
    return raw;
  }

  return roundTo(requestHoursPerDay(request) * Number(request?.days || 0));
}

function requestDayUnits(request) {
  return roundTo(requestHours(request) / HOURS_PER_DAY);
}

function hoursLabel(hours) {
  return `${hours} hour${Number(hours) === 1 ? "" : "s"}`;
}

function requestDurationLabel(request) {
  if (isSickTypeId(request?.typeId)) {
    return businessDaysLabel(request.days);
  }

  return `${businessDaysLabel(request.days)} / ${hoursLabel(requestHours(request))}`;
}

function requestDailyTimeLabel(request) {
  if (isSickTypeId(request?.typeId)) {
    return null;
  }

  if (request?.startTime && request?.endTime) {
    const start = formatTimeLabel(request.startTime);
    const end = formatTimeLabel(request.endTime);
    if (start && end) {
      return `${start} to ${end}`;
    }
  }

  if (requestHoursPerDay(request) === HOURS_PER_DAY) {
    return "Full day";
  }

  return `${hoursLabel(requestHoursPerDay(request))} per day`;
}

function buildBalances(db, userId) {
  return db.requestTypes.map((type) => {
    const relatedRequests = db.requests.filter(
      (request) =>
        request.userId === userId &&
        request.typeId === type.id &&
        request.status !== "denied"
    );

    const approved = relatedRequests
      .filter((request) => request.status === "approved")
      .reduce((total, request) => total + requestDayUnits(request), 0);

    const pending = relatedRequests
      .filter((request) => request.status === "pending")
      .reduce((total, request) => total + requestDayUnits(request), 0);

    const limited = Number.isFinite(type.annualAllowanceDays);
    const available = limited
      ? Math.max(type.annualAllowanceDays - approved - pending, 0)
      : null;

    return {
      typeId: type.id,
      typeName: type.name,
      accent: type.accent,
      allowance: limited ? type.annualAllowanceDays : null,
      approved: roundTo(approved),
      pending: roundTo(pending),
      available: limited ? roundTo(available) : null,
      limited
    };
  });
}

function decorateRequest(db, request) {
  const employee = getUser(db, request.userId);
  const manager = getUser(db, request.managerId);
  const type = getRequestType(db, request.typeId);

  return {
    ...request,
    employeeName: employee ? employee.name : "Unknown employee",
    employeeRole: employee ? employee.role : "employee",
    managerName: manager ? manager.name : "No manager assigned",
    typeName: type ? type.name : "Unknown type",
    typeAccent: type ? type.accent : "#5b6477",
    createdLabel: formatDateTime(request.createdAt),
    decisionLabel: request.decidedAt ? formatDateTime(request.decidedAt) : null,
    hoursPerDay: requestHoursPerDay(request),
    totalHours: requestHours(request),
    startTime: request.startTime || null,
    endTime: request.endTime || null,
    dailyTimeLabel: requestDailyTimeLabel(request),
    durationLabel: requestDurationLabel(request)
  };
}

function canApproveRequest(actor, request) {
  if (!actor || !request) {
    return false;
  }

  if (actor.role === "admin") {
    return true;
  }

  return actor.role === "manager" && request.managerId === actor.id;
}

function buildSummary(db, user) {
  const balances = buildBalances(db, user.id);
  const myRequests = db.requests.filter((request) => request.userId === user.id);
  const approvalQueue = db.requests.filter(
    (request) => request.status === "pending" && canApproveRequest(user, request)
  );

  const stats = {
    totalRequests: myRequests.length,
    pendingRequests: myRequests.filter((request) => request.status === "pending").length,
    approvedHours: myRequests
      .filter((request) => request.status === "approved")
      .reduce((total, request) => total + requestHours(request), 0),
    waitingForMe: approvalQueue.length
  };

  return {
    balances,
    stats: {
      ...stats,
      approvedHours: roundTo(stats.approvedHours)
    }
  };
}

function buildBootstrapPayload(db, currentUser) {
  const myRequests = db.requests
    .filter((request) => request.userId === currentUser.id)
    .map((request) => decorateRequest(db, request))
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));

  const approvalsQueue = db.requests
    .filter((request) => request.status === "pending" && canApproveRequest(currentUser, request))
    .map((request) => decorateRequest(db, request))
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));

  const teamTimeline = db.requests
    .filter((request) => {
      const requestUser = getUser(db, request.userId);
      return request.status === "approved" && requestUser?.team === currentUser.team;
    })
    .map((request) => decorateRequest(db, request))
    .sort((left, right) => new Date(left.startDate) - new Date(right.startDate));

  return {
    appName: db.appName,
    currentYear: db.currentYear,
    currentUser: {
      ...sanitizeUser(currentUser),
      summary: buildSummary(db, currentUser)
    },
    requestTypes: db.requestTypes,
    myRequests,
    approvalsQueue,
    teamTimeline
  };
}

function buildPublicConfigPayload(db) {
  return {
    appName: db.appName,
    signupManagers: db.users
      .filter((user) => user.role === "manager" || user.role === "admin")
      .map((user) => ({
        id: user.id,
        name: user.name,
        title: user.title,
        team: user.team,
        role: user.role
      }))
  };
}

function validateRequestCreation(db, actor, payload) {
  if (!actor) {
    return { error: "You must be signed in to create a request." };
  }

  const type = getRequestType(db, payload.typeId);
  if (!type) {
    return { error: "Please choose a valid time off type." };
  }

  let startDate = payload.startDate;
  let endDate = payload.endDate;
  let startTime = payload.startTime || null;
  let endTime = payload.endTime || null;
  const usesTimeRange = !isSickTypeId(type.id);

  if (usesTimeRange && (payload.startDateTime || payload.endDateTime)) {
    const startDateTime = parseLocalDateTime(payload.startDateTime);
    const endDateTime = parseLocalDateTime(payload.endDateTime);
    if (!startDateTime || !endDateTime) {
      return { error: "Start and end date/time values are required." };
    }

    const startParts = extractDateParts(payload.startDateTime);
    const endParts = extractDateParts(payload.endDateTime);
    startDate = startParts.date;
    endDate = endParts.date;
    startTime = startParts.time;
    endTime = endParts.time;
  }

  if (!startDate || !endDate) {
    return { error: "Start and end dates are required." };
  }

  const days = businessDaysBetween(startDate, endDate);
  if (days < 1) {
    return { error: "The request must include at least one business day." };
  }

  let hoursPerDay = Number(payload.hoursPerDay);
  if (usesTimeRange && startTime && endTime) {
    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return {
        error: "Choose an end time that is later than the start time."
      };
    }

    hoursPerDay = roundTo((endMinutes - startMinutes) / 60);
  }

  if (!usesTimeRange) {
    startTime = null;
    endTime = null;
    hoursPerDay = HOURS_PER_DAY;
  }

  if (!Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > HOURS_PER_DAY) {
    return {
      error: `Hours per day must be greater than 0 and no more than ${HOURS_PER_DAY}.`
    };
  }

  const manager = actor.managerId ? getUser(db, actor.managerId) : null;
  if (!manager && actor.role !== "admin") {
    return { error: "This employee does not have a manager assigned yet." };
  }

  const balances = buildBalances(db, actor.id);
  const matchingBalance = balances.find((balance) => balance.typeId === type.id);
  const requestedDayUnits = roundTo((days * hoursPerDay) / HOURS_PER_DAY);
  if (matchingBalance && matchingBalance.limited && requestedDayUnits > matchingBalance.available) {
    return {
      error: `This request exceeds the remaining ${type.name.toLowerCase()} balance.`
    };
  }

  return {
    value: {
      actor,
      managerId: manager ? manager.id : actor.id,
      startDate,
      endDate,
      startTime,
      endTime,
      days,
      hoursPerDay,
      totalHours: roundTo(days * hoursPerDay)
    }
  };
}

function createRequest(db, actor, payload) {
  const validation = validateRequestCreation(db, actor, payload);
  if (validation.error) {
    return validation;
  }

  const { managerId, startDate, endDate, startTime, endTime, days, hoursPerDay, totalHours } =
    validation.value;
  const now = new Date().toISOString();
  const request = {
    id: nextRequestId(db),
    userId: actor.id,
    managerId,
    typeId: payload.typeId,
    startDate,
    endDate,
    startTime,
    endTime,
    days,
    hoursPerDay,
    hours: totalHours,
    note: typeof payload.note === "string" ? payload.note.trim() : "",
    status: "pending",
    createdAt: now,
    decidedAt: null,
    decisionNote: ""
  };

  db.requests.push(request);
  writeDb(db);

  return { value: decorateRequest(db, request) };
}

function createAccount(db, payload) {
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const managerId = typeof payload.managerId === "string" ? payload.managerId : "";

  if (!name) {
    return { error: "Please enter a full name." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address." };
  }

  if (findUserByEmail(db, email)) {
    return { error: "An account with that email already exists." };
  }

  if (password.length < 8) {
    return { error: "Password must be at least 8 characters long." };
  }

  const manager = getUser(db, managerId);
  if (!manager || !["manager", "admin"].includes(manager.role)) {
    return { error: "Please choose a valid manager." };
  }

  const passwordRecord = createPasswordRecord(password);
  const user = {
    id: nextUserId(db),
    name,
    email,
    role: "employee",
    team: manager.team,
    title: title || "Team Member",
    managerId: manager.id,
    ...passwordRecord
  };

  db.users.push(user);
  writeDb(db);

  return {
    value: sanitizeUser(user)
  };
}

function decideRequest(db, actor, requestId, payload) {
  const request = db.requests.find((item) => item.id === requestId);
  if (!request) {
    return { error: "That request could not be found." };
  }

  if (request.status !== "pending") {
    return { error: "Only pending requests can be approved or denied." };
  }

  if (!canApproveRequest(actor, request)) {
    return { error: "This user is not allowed to make a decision on that request." };
  }

  if (!["approved", "denied"].includes(payload.decision)) {
    return { error: "Decision must be either approved or denied." };
  }

  request.status = payload.decision;
  request.decisionNote = typeof payload.note === "string" ? payload.note.trim() : "";
  request.decidedAt = new Date().toISOString();
  writeDb(db);

  return { value: decorateRequest(db, request) };
}

function serveStaticFile(res, requestPath) {
  const targetPath = APP_ROUTES.has(requestPath) ? "/index.html" : requestPath;
  const relativePath = decodeURIComponent(targetPath)
    .replace(/^[/\\]+/, "")
    .replace(/^(\.\.[/\\])+/, "");
  const filePath = path.resolve(PUBLIC_DIR, relativePath);

  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== PUBLIC_DIR) {
    sendError(res, 403, "Forbidden.", "FORBIDDEN");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendError(res, 404, "Not found.", "NOT_FOUND");
      return;
    }

    const extension = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream"
    });
    res.end(content);
  });
}

async function handleApi(req, res, url) {
  const db = readDb();
  const currentUser = getSessionUser(req, db);

  if (req.method === "GET" && url.pathname === "/api/public-config") {
    sendJson(res, 200, buildPublicConfigPayload(db));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/session") {
    try {
      const payload = await parseBody(req);
      const user = findUserByEmail(db, payload.email);
      const password = String(payload.password || "");

      if (!user || !verifyPassword(user, password)) {
        sendError(res, 401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
        return;
      }

      const token = createSession(user.id);
      sendJson(
        res,
        200,
        {
          message: `Signed in as ${user.name}.`,
          currentUser: sanitizeUser(user)
        },
        {
          "Set-Cookie": sessionCookieValue(token)
        }
      );
      return;
    } catch (error) {
      sendError(res, 400, error.message);
      return;
    }
  }

  if (req.method === "DELETE" && url.pathname === "/api/session") {
    clearSession(req);
    sendJson(
      res,
      200,
      {
        message: "Signed out."
      },
      {
        "Set-Cookie": expiredSessionCookieValue()
      }
    );
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/register") {
    try {
      const payload = await parseBody(req);
      const result = createAccount(db, payload);
      if (result.error) {
        sendError(res, 400, result.error);
        return;
      }

      sendJson(res, 201, {
        message: `Account created for ${result.value.name}.`,
        user: result.value
      });
      return;
    } catch (error) {
      sendError(res, 400, error.message);
      return;
    }
  }

  if (!currentUser) {
    sendError(res, 401, "Please sign in to continue.", "AUTH_REQUIRED");
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/bootstrap") {
    sendJson(res, 200, buildBootstrapPayload(db, currentUser));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/requests") {
    try {
      const payload = await parseBody(req);
      const result = createRequest(db, currentUser, payload);
      if (result.error) {
        sendError(res, 400, result.error);
        return;
      }

      sendJson(res, 201, {
        message: "Time off request submitted.",
        request: result.value
      });
      return;
    } catch (error) {
      sendError(res, 400, error.message);
      return;
    }
  }

  const decisionMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/decision$/);
  if (req.method === "POST" && decisionMatch) {
    try {
      const payload = await parseBody(req);
      const requestId = decodeURIComponent(decisionMatch[1]);
      const result = decideRequest(db, currentUser, requestId, payload);
      if (result.error) {
        sendError(res, 400, result.error);
        return;
      }

      sendJson(res, 200, {
        message: `Request ${payload.decision}.`,
        request: result.value
      });
      return;
    } catch (error) {
      sendError(res, 400, error.message);
      return;
    }
  }

  sendError(res, 404, "API route not found.", "NOT_FOUND");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    serveStaticFile(res, url.pathname);
  } catch (error) {
    console.error(error);
    sendError(res, 500, "Something went wrong on the server.", "SERVER_ERROR");
  }
});

ensureDatabase();

server.listen(PORT, HOST, () => {
  console.log(`TimeOff Portal is running on ${HOST}:${PORT}`);
});
