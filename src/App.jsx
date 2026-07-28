import { useEffect, useMemo, useState } from "react";
import {
  CalendarIcon,
  CheckCircledIcon,
  ClockIcon,
  DashboardIcon,
  PersonIcon,
  RocketIcon
} from "@radix-ui/react-icons";
import clockLogoUrl from "./assets/clock-logo.png";
import {
  Badge,
  Button,
  Callout,
  Card,
  Container,
  Flex,
  Heading,
  Select,
  Separator,
  Tabs,
  Text,
  TextArea,
  TextField
} from "@radix-ui/themes";

const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  dashboard: "/dashboard"
};

function normalizeRoute(pathname) {
  if (Object.values(ROUTES).includes(pathname)) {
    return pathname;
  }

  return ROUTES.home;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json"
    },
    ...options
  });

  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload.error || "Request failed.");
    error.status = response.status;
    error.code = payload.code;
    throw error;
  }

  return payload;
}

function roleLabel(role) {
  if (!role) {
    return "User";
  }

  return role.charAt(0).toUpperCase() + role.slice(1);
}

function formatDays(days) {
  const value = Number.isInteger(days) ? days : Number(days).toFixed(1).replace(/\.0$/, "");
  return `${value} day${Number(days) === 1 ? "" : "s"}`;
}

function formatHours(hours) {
  const value = Number.isInteger(hours) ? hours : Number(hours).toFixed(1).replace(/\.0$/, "");
  return `${value} hour${Number(hours) === 1 ? "" : "s"}`;
}

function formatWindow(startDate, endDate) {
  const format = new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric"
  });

  const start = format.format(new Date(`${startDate}T00:00:00`));
  const end = format.format(new Date(`${endDate}T00:00:00`));
  return start === end ? start : `${start} to ${end}`;
}

function monthKeyLabel(monthKey) {
  if (!monthKey) {
    return "All months";
  }

  const [year, month] = monthKey.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return new Intl.DateTimeFormat("en-CA", {
    month: "long",
    year: "numeric"
  }).format(date);
}

function monthEndFromKey(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month, 0);
  return date.toISOString().slice(0, 10);
}

function yearMonthKeys(year) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    return `${year}-${month}`;
  });
}

function requestTouchesMonth(request, monthKey) {
  if (!monthKey) {
    return true;
  }

  const monthStart = `${monthKey}-01`;
  const monthEnd = monthEndFromKey(monthKey);
  return request.startDate <= monthEnd && request.endDate >= monthStart;
}

function listMonthKeys(request) {
  const keys = [];
  const cursor = new Date(`${request.startDate}T00:00:00`);
  const end = new Date(`${request.endDate}T00:00:00`);

  while (cursor <= end) {
    keys.push(
      `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`
    );
    cursor.setMonth(cursor.getMonth() + 1, 1);
  }

  return [...new Set(keys)];
}

function listBusinessDays(startDate, endDate) {
  const cursor = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const days = [];

  while (cursor <= end) {
    const dayOfWeek = cursor.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      days.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

function formatBusinessDayLabel(dateValue) {
  return new Intl.DateTimeFormat("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric"
  }).format(new Date(`${dateValue}T00:00:00`));
}

function dayHoursLabel(hoursPerDay) {
  const value = Number.isInteger(hoursPerDay)
    ? hoursPerDay
    : Number(hoursPerDay).toFixed(1).replace(/\.0$/, "");
  return `${value}h`;
}

function isSickTypeId(typeId) {
  return typeId === "sick";
}

function formatDateTimeInput(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hours = String(value.getHours()).padStart(2, "0");
  const minutes = String(value.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function Flash({ flash }) {
  if (!flash) {
    return null;
  }

  return (
    <Card className={`flash-card ${flash.kind === "error" ? "flash-error" : "flash-success"}`}>
      <Text size="2" weight="medium">
        {flash.message}
      </Text>
    </Card>
  );
}

function ListFilters({ filters, setFilters, personOptions, monthOptions, typeOptions }) {
  return (
    <div className="filter-row">
      <div className="filter-control">
        <Text as="label" size="1" weight="medium">
          Person
        </Text>
        <Select.Root
          value={filters.person}
          onValueChange={(value) =>
            setFilters((current) => ({
              ...current,
              person: value
            }))
          }
        >
          <Select.Trigger />
          <Select.Content position="popper">
            <Select.Item value="all">All people</Select.Item>
            {personOptions.map((person) => (
              <Select.Item key={person} value={person}>
                {person}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
      <div className="filter-control">
        <Text as="label" size="1" weight="medium">
          Month
        </Text>
        <Select.Root
          value={filters.month}
          onValueChange={(value) =>
            setFilters((current) => ({
              ...current,
              month: value
            }))
          }
        >
          <Select.Trigger />
          <Select.Content position="popper">
            <Select.Item value="all">All months</Select.Item>
            {monthOptions.map((monthKey) => (
              <Select.Item key={monthKey} value={monthKey}>
                {monthKeyLabel(monthKey)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
      <div className="filter-control">
        <Text as="label" size="1" weight="medium">
          Type
        </Text>
        <Select.Root
          value={filters.type}
          onValueChange={(value) =>
            setFilters((current) => ({
              ...current,
              type: value
            }))
          }
        >
          <Select.Trigger />
          <Select.Content position="popper">
            <Select.Item value="all">All types</Select.Item>
            {typeOptions.map((typeName) => (
              <Select.Item key={typeName} value={typeName}>
                {typeName}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
    </div>
  );
}

function HighlightPill({ icon, label, value }) {
  return (
    <div className="highlight-pill">
      <div className="highlight-icon">{icon}</div>
      <div className="highlight-copy">
        <Text size="1" color="gray">
          {label}
        </Text>
        <Text weight="medium">{value}</Text>
      </div>
    </div>
  );
}

function TopNav({ currentUser, route, navigate, onLogout }) {
  return (
    <Flex align="center" gap="2" wrap="wrap" className="top-nav">
      {!currentUser ? (
        route === ROUTES.login || route === ROUTES.signup ? (
          <Button variant="ghost" color="gray" onClick={() => navigate(ROUTES.home)}>
            Home
          </Button>
        ) : (
          <>
            <Button variant={route === ROUTES.home ? "soft" : "ghost"} onClick={() => navigate(ROUTES.home)}>
              Home
            </Button>
            <Button variant="ghost" color="gray" onClick={() => navigate(ROUTES.login)}>
              Sign in
            </Button>
          </>
        )
      ) : (
        <>
          <Button variant={route === ROUTES.home ? "soft" : "ghost"} onClick={() => navigate(ROUTES.home)}>
            Home
          </Button>
          <Button
            variant={route === ROUTES.dashboard ? "soft" : "ghost"}
            onClick={() => navigate(ROUTES.dashboard)}
          >
            Dashboard
          </Button>
          <Badge color="gray" radius="large">
            {currentUser.name}
          </Badge>
          <Button variant="ghost" color="gray" onClick={onLogout}>
            Sign out
          </Button>
        </>
      )}
    </Flex>
  );
}

function HeroCopy({ route, currentUser }) {
  if (route === ROUTES.login) {
    return {
      eyebrow: "Sign In",
      title: "Access your portal.",
      subtitle: "Use your account to view balances, requests, approvals, and team time away.",
      highlights: [
        { icon: <DashboardIcon />, label: "Workspace", value: "Requests and approvals" },
        { icon: <ClockIcon />, label: "Balances", value: "Real-time leave view" }
      ]
    };
  }

  if (route === ROUTES.signup) {
    return {
      eyebrow: "Create Account",
      title: "Set up a new employee account.",
      subtitle: "New employee accounts can sign in immediately after registration.",
      highlights: [
        { icon: <PersonIcon />, label: "New hire", value: "Employee self-service" },
        { icon: <RocketIcon />, label: "Ready fast", value: "Create and sign in" }
      ]
    };
  }

  if (route === ROUTES.dashboard && currentUser) {
    return {
      eyebrow: `${roleLabel(currentUser.role)} Dashboard`,
      title: `${currentUser.name.split(" ")[0]}'s workspace.`,
      subtitle: "A quieter place to submit requests, review approvals, and stay on top of balances.",
      highlights: [
        { icon: <ClockIcon />, label: "Focus", value: "Track upcoming time away" },
        { icon: <CheckCircledIcon />, label: "Flow", value: "Keep approvals moving" }
      ]
    };
  }

  return {
    eyebrow: "People Ops",
    title: "Time off, simplified.",
    subtitle: "A clean place to request, review, and track time away.",
    highlights: [
      { icon: <CalendarIcon />, label: "Planning", value: "Book time away clearly" },
      { icon: <CheckCircledIcon />, label: "Approvals", value: "Review without the clutter" }
    ]
  };
}

function AuthPanel({ route, signupManagers, onLogin, onSignup, navigate, flash }) {
  const [loginEmail, setLoginEmail] = useState("amy.xiong@timeoff-portal.demo");
  const [loginPassword, setLoginPassword] = useState("TimeOff123!");
  const [signupForm, setSignupForm] = useState({
    name: "",
    email: "",
    title: "",
    managerId: signupManagers[0]?.id || "",
    password: ""
  });

  useEffect(() => {
    if (signupManagers.length && !signupForm.managerId) {
      setSignupForm((current) => ({
        ...current,
        managerId: signupManagers[0].id
      }));
    }
  }, [signupManagers, signupForm.managerId]);

  return (
    <Card size="3" className="side-card auth-panel-card">
      <Tabs.Root
        value={route === ROUTES.signup ? "signup" : "login"}
        onValueChange={(value) => navigate(value === "signup" ? ROUTES.signup : ROUTES.login)}
      >
        <Flex direction="column" gap="4">
          <div className="panel-intro">
            <Badge size="1" variant="soft" color="cyan">
              {route === ROUTES.signup ? "Create account" : "Sign in"}
            </Badge>
            <Heading size="4">
              {route === ROUTES.signup ? "Join the portal" : "Welcome back"}
            </Heading>
            <Text size="2" color="gray">
              {route === ROUTES.signup
                ? "Set up an employee account and choose the right manager."
                : "Pick up requests, approvals, and balances where you left off."}
            </Text>
          </div>
        <Tabs.List size="2">
          <Tabs.Trigger value="login">Sign in</Tabs.Trigger>
          <Tabs.Trigger value="signup">Create account</Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="login">
          <form
            className="stack-md"
            onSubmit={(event) => {
              event.preventDefault();
              onLogin({
                email: loginEmail,
                password: loginPassword
              });
            }}
          >
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="email">
                Email
              </Text>
              <TextField.Root
                id="email"
                type="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                size="3"
                required
              />
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="password">
                Password
              </Text>
              <TextField.Root
                id="password"
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                size="3"
                required
              />
            </div>
            <Button size="3" type="submit">
              Sign in
            </Button>
          </form>
        </Tabs.Content>

        <Tabs.Content value="signup">
          <form
            className="stack-md"
            onSubmit={(event) => {
              event.preventDefault();
              onSignup(signupForm);
            }}
          >
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="signup-name">
                Full name
              </Text>
              <TextField.Root
                id="signup-name"
                value={signupForm.name}
                onChange={(event) =>
                  setSignupForm((current) => ({
                    ...current,
                    name: event.target.value
                  }))
                }
                size="3"
                required
              />
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="signup-email">
                Email
              </Text>
              <TextField.Root
                id="signup-email"
                type="email"
                value={signupForm.email}
                onChange={(event) =>
                  setSignupForm((current) => ({
                    ...current,
                    email: event.target.value
                  }))
                }
                size="3"
                required
              />
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="signup-title">
                Job title
              </Text>
              <TextField.Root
                id="signup-title"
                value={signupForm.title}
                onChange={(event) =>
                  setSignupForm((current) => ({
                    ...current,
                    title: event.target.value
                  }))
                }
                size="3"
              />
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="signup-manager">
                Manager
              </Text>
              <Select.Root
                value={signupForm.managerId}
                onValueChange={(value) =>
                  setSignupForm((current) => ({
                    ...current,
                    managerId: value
                  }))
                }
                disabled={!signupManagers.length}
              >
                <Select.Trigger
                  id="signup-manager"
                  placeholder={signupManagers.length ? "Choose a manager" : "No managers available"}
                />
                <Select.Content position="popper">
                  {signupManagers.map((manager) => (
                    <Select.Item key={manager.id} value={manager.id}>
                      {manager.name} / {manager.title}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="signup-password">
                Password
              </Text>
              <TextField.Root
                id="signup-password"
                type="password"
                minLength="8"
                value={signupForm.password}
                onChange={(event) =>
                  setSignupForm((current) => ({
                    ...current,
                    password: event.target.value
                  }))
                }
                size="3"
                required
              />
            </div>
            <Button size="3" type="submit">
              Create account
            </Button>
          </form>
        </Tabs.Content>
        </Flex>
      </Tabs.Root>
      <Flash flash={flash} />
    </Card>
  );
}

function LandingPanel({ currentUser, flash, navigate }) {
  return (
    <Card size="3" className="side-card landing-panel-card">
      <Flex direction="column" gap="3">
        <Text size="1" color="gray" className="eyebrow-text">
          {currentUser ? "Current account" : "Start"}
        </Text>
        <Heading size="4">{currentUser ? currentUser.name : "TimeOff Portal"}</Heading>
        <Text color="gray" size="3">
          {currentUser
            ? "Open your dashboard when you're ready."
            : "Sign in or create an account to continue."}
        </Text>
        {!currentUser ? (
          <Flex gap="3" wrap="wrap">
            <Button size="3" onClick={() => navigate(ROUTES.login)}>
              Sign in
            </Button>
            <Button size="3" variant="soft" color="gray" onClick={() => navigate(ROUTES.signup)}>
              Create account
            </Button>
          </Flex>
        ) : null}
        {!currentUser ? (
          <Callout.Root color="cyan" variant="soft">
            <Callout.Icon>
              <RocketIcon />
            </Callout.Icon>
            <Callout.Text>
              Start with a clean employee account and submit requests right away.
            </Callout.Text>
          </Callout.Root>
        ) : null}
        <Flash flash={flash} />
      </Flex>
    </Card>
  );
}

function DashboardPanel({ currentUser, metrics, navigate, onLogout, flash }) {
  return (
    <Card size="3" className="side-card dashboard-panel-card">
      <Flex direction="column" gap="4">
        <div>
          <Text size="1" color="gray" className="eyebrow-text">
            Signed in
          </Text>
          <Heading size="5">{currentUser.name}</Heading>
          <Text color="gray" size="2">
            {currentUser.title}
          </Text>
        </div>
        <Flex gap="2" wrap="wrap">
          <Badge color="gray" variant="soft" size="2">
            {metrics.myRequests} requests
          </Badge>
          <Badge color="jade" variant="soft" size="2">
            {metrics.timeline} timeline
          </Badge>
        </Flex>
        <Callout.Root color="gray" variant="soft">
          <Callout.Icon>
            <DashboardIcon />
          </Callout.Icon>
          <Callout.Text>Use the dashboard to submit time off and review manager decisions.</Callout.Text>
        </Callout.Root>
        <Flex gap="2" wrap="wrap">
          <Button variant="soft" color="gray" onClick={() => navigate(ROUTES.home)}>
            Home
          </Button>
          <Button variant="ghost" color="gray" onClick={onLogout}>
            Sign out
          </Button>
        </Flex>
        <Flash flash={flash} />
      </Flex>
    </Card>
  );
}

function LandingPage({ currentUser, navigate }) {
  return (
    <Card size="4" className="landing-banner-card">
      <div className="landing-bar">
        <div className="landing-copy">
          <Badge size="2" variant="soft" color="cyan" className="landing-badge">
            People ops
          </Badge>
          <Heading size="7">Request, approve, track.</Heading>
          <Text color="gray" size="3">
            TimeOff Portal keeps time away workflows in one place without extra noise.
          </Text>
        </div>
        <Flex gap="3" wrap="wrap" className="landing-actions">
          {currentUser ? (
            <Button size="3" onClick={() => navigate(ROUTES.dashboard)}>
              Open dashboard
            </Button>
          ) : (
            <>
              <Button size="3" onClick={() => navigate(ROUTES.login)}>
                Sign in
              </Button>
              <Button size="3" variant="soft" color="gray" onClick={() => navigate(ROUTES.signup)}>
                Create account
              </Button>
            </>
          )}
        </Flex>
      </div>
    </Card>
  );
}

function Stats({ summary }) {
  const stats = [
    { label: "Requests", value: summary.stats.totalRequests, icon: <DashboardIcon />, tone: "cyan" },
    { label: "Pending", value: summary.stats.pendingRequests, icon: <ClockIcon />, tone: "amber" },
    {
      label: "Approved hours",
      value: formatHours(summary.stats.approvedHours),
      icon: <CheckCircledIcon />,
      tone: "jade"
    },
    { label: "Waiting for me", value: summary.stats.waitingForMe, icon: <PersonIcon />, tone: "violet" }
  ];

  return (
    <Card size="3" className="section-card">
      <Flex direction="column" gap="4">
        <Heading size="4">Overview</Heading>
        <div className="stat-grid">
          {stats.map((item) => (
            <Card key={item.label} variant="surface" className={`stat-item stat-${item.tone}`}>
              <Flex direction="column" gap="3">
                <div className="stat-icon">{item.icon}</div>
                <div>
                  <Text size="2" color="gray">
                    {item.label}
                  </Text>
                  <Heading size="6">{item.value}</Heading>
                </div>
              </Flex>
            </Card>
          ))}
        </div>
      </Flex>
    </Card>
  );
}

function Balances({ balances }) {
  return (
    <Card size="3" className="section-card">
      <Flex direction="column" gap="4">
        <Heading size="4">Balances</Heading>
        <div className="stack-sm">
          {balances.map((balance) => (
            <div key={balance.typeId} className="balance-row">
              <div className="balance-copy">
                <Text as="div" weight="medium" size="4">
                  {balance.typeName}
                </Text>
                <Text as="div" size="2" color="gray">
                  {balance.limited ? `${formatDays(balance.allowance)} yearly allowance` : "No fixed cap"}
                </Text>
              </div>
              <div className="balance-value">
                <Text as="div" weight="medium" size="5">
                  {balance.limited ? formatDays(balance.available) : "Flexible"}
                </Text>
                <Text as="div" size="1" color="gray">
                  {formatDays(balance.pending)} pending
                </Text>
              </div>
            </div>
          ))}
        </div>
      </Flex>
    </Card>
  );
}

function RequestForm({ currentUser, requestTypes, onSubmit }) {
  const defaultStart = new Date();
  defaultStart.setDate(defaultStart.getDate() + 7);
  defaultStart.setHours(9, 0, 0, 0);
  const defaultEnd = new Date(defaultStart);
  defaultEnd.setHours(17, 0, 0, 0);
  const formatDateInput = (value) => value.toISOString().slice(0, 10);

  const [form, setForm] = useState({
    typeId: requestTypes[0]?.id || "",
    startDate: formatDateInput(defaultStart),
    endDate: formatDateInput(defaultEnd),
    startDateTime: formatDateTimeInput(defaultStart),
    endDateTime: formatDateTimeInput(defaultEnd),
    note: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSickLeave = isSickTypeId(form.typeId);

  useEffect(() => {
    if (requestTypes.length && !form.typeId) {
      setForm((current) => ({
        ...current,
        typeId: requestTypes[0].id
      }));
    }
  }, [requestTypes, form.typeId]);

  const resetForm = () => {
    setForm({
      typeId: requestTypes[0]?.id || "",
      startDate: formatDateInput(defaultStart),
      endDate: formatDateInput(defaultEnd),
      startDateTime: formatDateTimeInput(defaultStart),
      endDateTime: formatDateTimeInput(defaultEnd),
      note: ""
    });
  };

  return (
    <Card size="3" className="section-card">
      <Flex direction="column" gap="4">
        <Flex justify="between" align="center" wrap="wrap" gap="3">
          <Heading size="4">Request time off</Heading>
          <Badge color="gray" variant="soft" size="2">
            {currentUser.team} / {currentUser.title}
          </Badge>
        </Flex>
        <form
          className="stack-md"
          onSubmit={async (event) => {
            event.preventDefault();

            if (isSubmitting) {
              return;
            }

            setIsSubmitting(true);
            try {
              await onSubmit(
                isSickLeave
                  ? {
                      typeId: form.typeId,
                      startDate: form.startDate,
                      endDate: form.endDate,
                      note: form.note
                    }
                  : {
                      typeId: form.typeId,
                      startDateTime: form.startDateTime,
                      endDateTime: form.endDateTime,
                      note: form.note
                    }
              );
              resetForm();
            } finally {
              setIsSubmitting(false);
            }
          }}
        >
          <div className="field-grid">
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor="typeId">
                Type
              </Text>
              <Select.Root
                value={form.typeId}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    typeId: value
                  }))
                }
              >
                <Select.Trigger id="typeId" />
                <Select.Content position="popper">
                  {requestTypes.map((type) => (
                    <Select.Item key={type.id} value={type.id}>
                      {type.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor={isSickLeave ? "startDate" : "startDateTime"}>
                Start
              </Text>
              <TextField.Root
                id={isSickLeave ? "startDate" : "startDateTime"}
                type={isSickLeave ? "date" : "datetime-local"}
                size="3"
                value={isSickLeave ? form.startDate : form.startDateTime}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [isSickLeave ? "startDate" : "startDateTime"]: event.target.value
                  }))
                }
                required
              />
            </div>
            <div className="field">
              <Text as="label" size="2" weight="medium" htmlFor={isSickLeave ? "endDate" : "endDateTime"}>
                End
              </Text>
              <TextField.Root
                id={isSickLeave ? "endDate" : "endDateTime"}
                type={isSickLeave ? "date" : "datetime-local"}
                size="3"
                value={isSickLeave ? form.endDate : form.endDateTime}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [isSickLeave ? "endDate" : "endDateTime"]: event.target.value
                  }))
                }
                required
              />
            </div>
            <div className="field field-full">
              <Text as="label" size="2" weight="medium" htmlFor="note">
                Notes
              </Text>
              <TextArea
                id="note"
                size="3"
                value={form.note}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    note: event.target.value
                  }))
                }
                placeholder="Share coverage notes or context."
              />
              <Text size="1" color="gray">
                {isSickLeave
                  ? "Sick leave is tracked as full days."
                  : "Pick the date and time range. Same-day partial time off works here too."}
              </Text>
            </div>
          </div>
          <Flex gap="2" wrap="wrap">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Submit request"}
            </Button>
            <Button type="button" variant="soft" color="gray" onClick={resetForm} disabled={isSubmitting}>
              Clear
            </Button>
          </Flex>
        </form>
      </Flex>
    </Card>
  );
}

function RequestList({ title, requests, emptyLabel, withDecision, onDecision, currentYear }) {
  const [decisionNotes, setDecisionNotes] = useState({});
  const [filters, setFilters] = useState({
    person: "all",
    month: "all",
    type: "all"
  });

  const personOptions = useMemo(
    () =>
      [...new Set(requests.map((request) => request.employeeName).filter(Boolean))].sort((left, right) =>
        left.localeCompare(right)
      ),
    [requests]
  );

  const monthOptions = useMemo(
    () =>
      currentYear
        ? yearMonthKeys(currentYear)
        : [...new Set(requests.flatMap((request) => listMonthKeys(request)))].sort((left, right) =>
            right.localeCompare(left)
          ),
    [currentYear, requests]
  );

  const typeOptions = useMemo(
    () =>
      [...new Set(requests.map((request) => request.typeName).filter(Boolean))].sort((left, right) =>
        left.localeCompare(right)
      ),
    [requests]
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((request) => {
        const matchesPerson =
          filters.person === "all" || request.employeeName === filters.person;
        const matchesMonth =
          filters.month === "all" || requestTouchesMonth(request, filters.month);
        const matchesType = filters.type === "all" || request.typeName === filters.type;

        return matchesPerson && matchesMonth && matchesType;
      }),
    [filters.month, filters.person, filters.type, requests]
  );

  useEffect(() => {
    setDecisionNotes({});
  }, [requests]);

  return (
    <Card size="3" className="section-card">
      <Flex direction="column" gap="4">
        <Flex justify="between" align="center" wrap="wrap" gap="3">
          <Heading size="4">{title}</Heading>
          <Badge color="gray" variant="soft" size="2">
            {filteredRequests.length} shown
          </Badge>
        </Flex>
        <ListFilters
          filters={filters}
          setFilters={setFilters}
          personOptions={personOptions}
          monthOptions={monthOptions}
          typeOptions={typeOptions}
        />
        <div className="stack-sm">
          {filteredRequests.length ? (
            filteredRequests.map((request) => (
              <Card key={request.id} variant="surface" className="request-item-card">
                <Flex direction="column" gap="3">
                  <Flex justify="between" align="start" gap="3" wrap="wrap">
                    <div className="request-header-copy">
                      <Text as="div" weight="medium" size="4">
                        {withDecision ? `${request.employeeName} / ${request.typeName}` : request.typeName}
                      </Text>
                      <Text as="div" size="2" color="gray">
                        {formatWindow(request.startDate, request.endDate)}
                      </Text>
                    </div>
                    <Flex gap="2" wrap="wrap" justify="end">
                      <Badge color="green" variant="soft">
                        {formatHours(request.totalHours)}
                      </Badge>
                      <Badge
                        color={
                          request.status === "approved"
                            ? "gray"
                            : request.status === "denied"
                              ? "red"
                              : "blue"
                        }
                        variant="soft"
                      >
                        {request.status}
                      </Badge>
                    </Flex>
                  </Flex>
                  <Text size="2" color="gray">
                    {request.note || (withDecision ? "No note provided." : "No note added.")}
                  </Text>
                  <Flex gap="3" wrap="wrap">
                    <Text size="1" color="gray">
                      Submitted {request.createdLabel}
                    </Text>
                    {request.dailyTimeLabel ? (
                      <Text size="1" color="gray">
                        {request.dailyTimeLabel}
                      </Text>
                    ) : null}
                    {!withDecision ? (
                      <Text size="1" color="gray">
                        Approver: {request.managerName}
                      </Text>
                    ) : null}
                  </Flex>
                  {request.decisionNote && !withDecision ? (
                    <Text size="2" color="gray">
                      Decision note: {request.decisionNote}
                    </Text>
                  ) : null}
                  {withDecision ? (
                    <>
                      <Separator size="4" />
                      <TextArea
                        size="2"
                        value={decisionNotes[request.id] || ""}
                        onChange={(event) =>
                          setDecisionNotes((current) => ({
                            ...current,
                            [request.id]: event.target.value
                          }))
                        }
                        placeholder="Optional feedback"
                      />
                      <Flex gap="2" wrap="wrap">
                        <Button
                          color="green"
                          variant="soft"
                          onClick={() =>
                            onDecision(request.id, {
                              decision: "approved",
                              note: decisionNotes[request.id] || ""
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          color="red"
                          variant="soft"
                          onClick={() =>
                            onDecision(request.id, {
                              decision: "denied",
                              note: decisionNotes[request.id] || ""
                            })
                          }
                        >
                          Deny
                        </Button>
                      </Flex>
                    </>
                  ) : null}
                </Flex>
              </Card>
            ))
          ) : (
            <Card variant="surface">
              <Text size="2" color="gray">
                No requests match the current filters.
              </Text>
            </Card>
          )}
        </div>
      </Flex>
    </Card>
  );
}

function TeamTimeline({ requests, currentYear }) {
  const [filters, setFilters] = useState({
    person: "all",
    month: "all",
    type: "all"
  });

  const personOptions = useMemo(
    () =>
      [...new Set(requests.map((request) => request.employeeName).filter(Boolean))].sort((left, right) =>
        left.localeCompare(right)
      ),
    [requests]
  );

  const monthOptions = useMemo(
    () =>
      currentYear
        ? yearMonthKeys(currentYear)
        : [...new Set(requests.flatMap((request) => listMonthKeys(request)))].sort((left, right) =>
            right.localeCompare(left)
          ),
    [currentYear, requests]
  );

  const typeOptions = useMemo(
    () =>
      [...new Set(requests.map((request) => request.typeName).filter(Boolean))].sort((left, right) =>
        left.localeCompare(right)
      ),
    [requests]
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((request) => {
        const matchesPerson =
          filters.person === "all" || request.employeeName === filters.person;
        const matchesMonth =
          filters.month === "all" || requestTouchesMonth(request, filters.month);
        const matchesType = filters.type === "all" || request.typeName === filters.type;

        return matchesPerson && matchesMonth && matchesType;
      }),
    [filters.month, filters.person, filters.type, requests]
  );

  return (
    <Card size="3" className="section-card">
      <Flex direction="column" gap="4">
        <Flex justify="between" align="center" wrap="wrap" gap="3">
          <Heading size="4">Team timeline</Heading>
          <Badge color="gray" variant="soft" size="2">
            {filteredRequests.length} shown
          </Badge>
        </Flex>
        <ListFilters
          filters={filters}
          setFilters={setFilters}
          personOptions={personOptions}
          monthOptions={monthOptions}
          typeOptions={typeOptions}
        />
        <div className="stack-sm">
          {filteredRequests.length ? (
            filteredRequests.map((request) => (
              <Card key={request.id} variant="surface" className="request-item-card">
                <Flex direction="column" gap="3">
                  <Flex justify="between" align="start" gap="3" wrap="wrap">
                    <div className="request-header-copy">
                      <Text as="div" weight="medium">
                        {request.employeeName}
                      </Text>
                      <Text as="div" size="2" color="gray">
                        {request.typeName} / {formatWindow(request.startDate, request.endDate)}
                      </Text>
                    </div>
                    <Badge color="green" variant="soft">
                      {formatHours(request.totalHours)}
                    </Badge>
                  </Flex>
                  <div className="timeline-day-list">
                    {listBusinessDays(request.startDate, request.endDate).map((day) => (
                      <div key={`${request.id}-${day}`} className="timeline-day-item">
                        <CalendarIcon />
                        <Text size="1">
                          {request.dailyTimeLabel
                            ? `${formatBusinessDayLabel(day)} / ${request.dailyTimeLabel}`
                            : formatBusinessDayLabel(day)}
                        </Text>
                      </div>
                    ))}
                  </div>
                </Flex>
              </Card>
            ))
          ) : (
            <Card variant="surface">
              <Text size="2" color="gray">
                No timeline entries match the current filters.
              </Text>
            </Card>
          )}
        </div>
      </Flex>
    </Card>
  );
}

function Dashboard({ bootstrap, onRequestSubmit }) {
  const currentUser = bootstrap.currentUser;

  return (
    <>
      <div className="dashboard-grid dashboard-grid-summary">
        <Stats summary={currentUser.summary} />
        <Balances balances={currentUser.summary.balances} />
      </div>
      <div className="dashboard-grid dashboard-grid-workflow">
        <RequestForm
          currentUser={currentUser}
          requestTypes={bootstrap.requestTypes}
          onSubmit={onRequestSubmit}
        />
        <RequestList
          title="My requests"
          requests={bootstrap.myRequests}
          emptyLabel="No requests yet."
          withDecision={false}
          currentYear={bootstrap.currentYear}
        />
      </div>
      <TeamTimeline requests={bootstrap.teamTimeline} currentYear={bootstrap.currentYear} />
    </>
  );
}

export default function App() {
  const [route, setRoute] = useState(normalizeRoute(window.location.pathname));
  const [bootstrap, setBootstrap] = useState(null);
  const [publicConfig, setPublicConfig] = useState(null);
  const [flash, setFlash] = useState(null);

  const currentUser = bootstrap?.currentUser || null;
  const signupManagers = publicConfig?.signupManagers || [];

  const metrics = useMemo(
    () =>
      bootstrap
        ? {
            myRequests: bootstrap.myRequests.length,
            timeline: bootstrap.teamTimeline.length
          }
        : {
            myRequests: 0,
            timeline: 0
          },
    [bootstrap]
  );

  useEffect(() => {
    const existingIcon = document.querySelector("link[rel='icon']");
    const icon = existingIcon || document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/png";
    icon.href = clockLogoUrl;

    if (!existingIcon) {
      document.head.appendChild(icon);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!flash) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setFlash(null);
    }, 3500);

    return () => window.clearTimeout(timeoutId);
  }, [flash]);

  const navigate = (path, options = {}) => {
    const nextRoute = normalizeRoute(path);
    const currentPath = window.location.pathname;
    const method = options.replace ? "replaceState" : "pushState";

    if (currentPath !== nextRoute) {
      window.history[method]({}, "", nextRoute);
    } else if (options.replace) {
      window.history.replaceState({}, "", nextRoute);
    }

    setRoute(nextRoute);
  };

  const refreshBootstrap = async (requestedRoute = route) => {
    try {
      const payload = await api("/api/bootstrap");
      setBootstrap(payload);

      if (requestedRoute === ROUTES.login || requestedRoute === ROUTES.signup) {
        navigate(ROUTES.dashboard, { replace: true });
      }

      return payload;
    } catch (error) {
      if (error.status === 401) {
        setBootstrap(null);
        if (requestedRoute === ROUTES.dashboard) {
          navigate(ROUTES.login, { replace: true });
        }
        return null;
      }

      throw error;
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const config = await api("/api/public-config");
        setPublicConfig(config);
        await refreshBootstrap(route);
      } catch (error) {
        setFlash({
          kind: "error",
          message: error.message
        });
      }
    };

    load();
    // Intentional one-time bootstrap for client app startup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (currentUser && (route === ROUTES.login || route === ROUTES.signup)) {
      navigate(ROUTES.dashboard, { replace: true });
      return;
    }

    if (!currentUser && route === ROUTES.dashboard) {
      navigate(ROUTES.login, { replace: true });
    }
  }, [currentUser, route]);

  const handleLogin = async (form) => {
    await api("/api/session", {
      method: "POST",
      body: JSON.stringify(form)
    });

    await refreshBootstrap(ROUTES.dashboard);
    setFlash({
      kind: "success",
      message: "Signed in successfully."
    });
  };

  const handleSignup = async (form) => {
    await api("/api/register", {
      method: "POST",
      body: JSON.stringify(form)
    });

    navigate(ROUTES.login, { replace: true });
    setFlash({
      kind: "success",
      message: "Account created. You can sign in now."
    });
  };

  const handleLogout = async () => {
    await api("/api/session", {
      method: "DELETE"
    });

    setBootstrap(null);
    navigate(ROUTES.home, { replace: true });
    setFlash({
      kind: "success",
      message: "Signed out."
    });
  };

  const handleRequestSubmit = async (form) => {
    await api("/api/requests", {
      method: "POST",
      body: JSON.stringify(form)
    });

    await refreshBootstrap(ROUTES.dashboard);
    setFlash({
      kind: "success",
      message: "Time off request submitted."
    });
  };

  const hero = HeroCopy({ route, currentUser });

  let sidePanel = <LandingPanel currentUser={currentUser} flash={flash} navigate={navigate} />;
  let mainContent = currentUser ? <LandingPage currentUser={currentUser} navigate={navigate} /> : null;

  if (route === ROUTES.login || route === ROUTES.signup) {
    sidePanel = (
      <AuthPanel
        route={route}
        signupManagers={signupManagers}
        onLogin={handleLogin}
        onSignup={handleSignup}
        navigate={navigate}
        flash={flash}
      />
    );
    mainContent = null;
  } else if (route === ROUTES.dashboard && bootstrap) {
    sidePanel = (
      <DashboardPanel
        currentUser={currentUser}
        metrics={metrics}
        navigate={navigate}
        onLogout={handleLogout}
        flash={flash}
      />
    );
    mainContent = (
      <Dashboard
        bootstrap={bootstrap}
        onRequestSubmit={handleRequestSubmit}
      />
    );
  }

  return (
    <Container size="4" className="page-shell">
      <Flex direction="column" gap="5">
        <Card size="3">
          <Flex direction="column" gap="4">
            <Flex justify="between" align="center" wrap="wrap" gap="3" className="app-header">
              <button className="brand-button" type="button" onClick={() => navigate(ROUTES.home)}>
                <img className="brand-mark" src={clockLogoUrl} alt="TimeOff Portal logo" />
                <span className="brand-copy">
                  <span className="brand-name">TimeOff Portal</span>
                  <span className="brand-tag">Requests, approvals, and balances</span>
                </span>
              </button>
              <TopNav
                currentUser={currentUser}
                route={route}
                navigate={navigate}
                onLogout={handleLogout}
              />
            </Flex>
            <Separator size="4" />
            <div className="hero-grid">
              <Card variant="surface" size="4" className="hero-copy-card hero-gradient-card">
                <Flex direction="column" gap="4">
                  <Text size="1" color="gray" className="eyebrow-text">
                    {hero.eyebrow}
                  </Text>
                  <Heading size="8" className="hero-title">
                    {hero.title}
                  </Heading>
                  <Text color="gray" size="3" className="hero-subtitle">
                    {hero.subtitle}
                  </Text>
                  <div className="highlight-row">
                    {hero.highlights.map((item) => (
                      <HighlightPill
                        key={item.label}
                        icon={item.icon}
                        label={item.label}
                        value={item.value}
                      />
                    ))}
                  </div>
                </Flex>
              </Card>
              {sidePanel}
            </div>
          </Flex>
        </Card>

        {mainContent}
      </Flex>
    </Container>
  );
}
