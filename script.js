const SVG_NS = "http://www.w3.org/2000/svg";

const graphNodes = [];
const graphEdges = [];

let builderMode = "vertex";
let selectedNodeId = null;
let selectedEdgeId = null;
let edgeFirstNode = null;
let draggingNodeId = null;
let viewMode = "abstract";
let activeScene = null;
let dijkstraSteps = [];
let stepIndex = -1;
let autoplayTimer = null;

const canvas = document.getElementById("graphCanvas");
const sceneLayer = document.getElementById("sceneLayer");
const edgeLayer = document.getElementById("edgesLayer");
const nodeLayer = document.getElementById("nodesLayer");
const startSelect = document.getElementById("startNode");
const endSelect = document.getElementById("endNode");
const speedSlider = document.getElementById("speedSlider");

const SCENE_CONFIG = {
  industry: {
    image: "image/bc76b754-a895-42aa-a8eb-0b47216a39fa.png",
    opacity: 0.78,
    overlayColor: "#0B0E11",
    overlayOpacity: 0.28,
    unit: "км",
    nodes: [
      ["A", "Заводський комплекс", 212, 102],
      ["B", "Складський комплекс", 670, 104],
      ["C", "Контейнерний термінал", 460, 200],
      ["D", "Автозаправна станція", 92, 298],
      ["E", "Сервісний центр", 843, 310],
      ["F", "Трак-стоянка", 550, 453]
    ],
    edges: [
      ["A", "C", 4.2],
      ["B", "C", 2.8],
      ["A", "D", 3.1],
      ["C", "D", 2.4],
      ["C", "E", 5.3],
      ["C", "F", 3.7],
      ["E", "F", 2.1],
      ["B", "E", 4.6]
    ]
  },
  transport: {
    image: "image/97e85fec-877f-48fb-abc5-63efb89fd953.png",
    opacity: 0.8,
    overlayColor: "#0B0E11",
    overlayOpacity: 0.25,
    unit: "хв",
    nodes: [
      ["A", "Залізничний вокзал", 196, 63],
      ["B", "Аеропорт", 654, 53],
      ["C", "Лікарня", 442, 172],
      ["D", "Стадіон", 136, 327],
      ["E", "Морський порт", 782, 291],
      ["F", "Житловий район", 518, 460]
    ],
    edges: [
      ["A", "C", 12],
      ["B", "C", 18],
      ["A", "D", 16],
      ["C", "D", 9],
      ["C", "E", 24],
      ["C", "F", 13],
      ["E", "F", 15],
      ["B", "E", 20]
    ]
  },
  energy: {
    image: "image/15b3114e-85f0-4160-a576-e02053c88709.png",
    opacity: 0.8,
    overlayColor: "#0B0E11",
    overlayOpacity: 0.26,
    unit: "ум. од.",
    nodes: [
      ["A", "Атомна електростанція", 294, 58],
      ["B", "Гідроелектростанція", 712, 40],
      ["C", "Підстанція", 460, 212],
      ["D", "Вітрова електростанція", 770, 266],
      ["E", "Сонячна електростанція", 185, 355],
      ["F", "Диспетчерський центр", 619, 472]
    ],
    edges: [
      ["A", "C", 5.4],
      ["B", "C", 4.1],
      ["A", "E", 7.2],
      ["C", "E", 3.5],
      ["C", "D", 4.8],
      ["C", "F", 2.6],
      ["D", "F", 3.9],
      ["B", "D", 2.2]
    ]
  }
};

const abstractNodes = [
  ["A", "A", 150, 300],
  ["B", "B", 350, 145],
  ["C", "C", 350, 455],
  ["D", "D", 560, 300],
  ["E", "E", 760, 150],
  ["F", "F", 760, 455]
];

const abstractEdges = [
  ["A", "B", 4],
  ["A", "C", 2],
  ["B", "D", 5],
  ["C", "B", 1],
  ["C", "D", 8],
  ["D", "E", 2],
  ["D", "F", 6],
  ["E", "F", 3]
];

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
  return element;
}

function setStatus(text, searching = false) {
  const status = document.getElementById("canvasStatus");
  if (!status) return;
  status.classList.toggle("searching", searching);
  const label = status.querySelector("span");
  if (label) {
    label.textContent = text;
  }
}

function findNode(id) {
  return graphNodes.find(node => node.id === id);
}

function findNodeLabel(id) {
  const node = findNode(id);
  return node ? node.label : id;
}

function neighborsOf(id) {
  const result = [];
  graphEdges.forEach(edge => {
    if (edge.from === id) {
      result.push({ id: edge.to, weight: edge.weight, edgeId: edge.id });
    }
    if (edge.to === id) {
      result.push({ id: edge.from, weight: edge.weight, edgeId: edge.id });
    }
  });
  return result;
}

function updateOptions() {
  const oldStart = startSelect.value;
  const oldEnd = endSelect.value;

  startSelect.replaceChildren();
  endSelect.replaceChildren();

  graphNodes.forEach(node => {
    startSelect.add(new Option(node.label, node.id));
    endSelect.add(new Option(node.label, node.id));
  });

  if (graphNodes.some(node => node.id === oldStart)) {
    startSelect.value = oldStart;
  }
  if (graphNodes.some(node => node.id === oldEnd)) {
    endSelect.value = oldEnd;
  }
  if (!startSelect.value && graphNodes[0]) {
    startSelect.value = graphNodes[0].id;
  }
  if (!endSelect.value && graphNodes[1]) {
    endSelect.value = graphNodes[1].id;
  }
}

function stopAutoplay() {
  if (autoplayTimer) {
    clearInterval(autoplayTimer);
    autoplayTimer = null;
  }
  const autoplayButton = document.getElementById("autoplayButton");
  if (autoplayButton) {
    autoplayButton.textContent = "Автопрогравання";
  }
}

function resetAlgorithm() {
  stopAutoplay();
  dijkstraSteps = [];
  stepIndex = -1;

  document.getElementById("stepCounter").textContent = "0 / 0";
  document.getElementById("stepExplanation").textContent =
    "Оберіть маршрут і натисніть «Наступний крок».";
  document.getElementById("progressBar").style.width = "0%";
  document.getElementById("distanceTable").innerHTML =
    '<tr><td colspan="3">Кроки ще не розраховані</td></tr>';

  setStatus(viewMode === "builder" ? "РЕЖИМ РЕДАКТОРА" : "ГОТОВО ДО ЗАПУСКУ");
  render();
}

function loadNodes(nodes, edges) {
  graphNodes.length = 0;
  graphEdges.length = 0;
  selectedNodeId = null;
  selectedEdgeId = null;
  edgeFirstNode = null;

  nodes.forEach(([id, label, x, y]) => {
    graphNodes.push({ id, label, x, y });
  });

  edges.forEach(([from, to, weight], index) => {
    graphEdges.push({ id: `e${index}`, from, to, weight });
  });

  updateOptions();
  resetAlgorithm();
}

function loadScene(sceneKey) {
  const scene = SCENE_CONFIG[sceneKey];
  if (!scene) return;

  activeScene = scene;
  viewMode = sceneKey;
  loadNodes(scene.nodes, scene.edges);
  startSelect.value = "A";
  endSelect.value = "F";
  setStatus("ГОТОВО ДО ЗАПУСКУ");
  render();
}

function loadAbstract() {
  activeScene = null;
  viewMode = "abstract";
  loadNodes(abstractNodes, abstractEdges);
  startSelect.value = "A";
  endSelect.value = "E";
  render();
}

function loadBuilder() {
  activeScene = null;
  viewMode = "builder";
  loadNodes([], []);
  startSelect.value = "A";
  endSelect.value = "F";
  document.querySelector(".builder-section").classList.add("visible");
  setStatus("РЕЖИМ РЕДАКТОРА");
}

function renderSceneBackground() {
  sceneLayer.replaceChildren();
  if (!activeScene) return;

  sceneLayer.appendChild(
    svgElement("image", {
      href: activeScene.image,
      x: 0,
      y: 0,
      width: 900,
      height: 600,
      preserveAspectRatio: "xMidYMid slice",
      opacity: activeScene.opacity
    })
  );

  sceneLayer.appendChild(
    svgElement("rect", {
      x: 0,
      y: 0,
      width: 900,
      height: 600,
      fill: activeScene.overlayColor,
      opacity: activeScene.overlayOpacity
    })
  );
}

function render() {
  renderSceneBackground();
  edgeLayer.replaceChildren();
  nodeLayer.replaceChildren();

  document.getElementById("canvasEmpty").hidden = graphNodes.length > 0;

  const step = dijkstraSteps[stepIndex];

  graphEdges.forEach(edge => {
    const from = graphNodes.find(node => node.id === edge.from);
    const to = graphNodes.find(node => node.id === edge.to);
    if (!from || !to) return;

    let color = activeScene ? "#CBD5E1" : "#5D6872";
    let width = activeScene ? 2.5 : 2;

    if (step?.edgeStates?.[edge.id] === "active") {
      color = "#F5C542";
      width = 4;
    }
    if (step?.edgeStates?.[edge.id] === "path") {
      color = "#34D399";
      width = 5;
    }
    if (edge.id === selectedEdgeId) {
      color = "#FFFFFF";
      width = Math.max(width, 3.5);
    }

    const line = svgElement("line", {
      x1: from.x,
      y1: from.y,
      x2: to.x,
      y2: to.y,
      stroke: color,
      "stroke-width": width,
      "stroke-linecap": "round",
      "data-edge-id": edge.id
    });
    edgeLayer.appendChild(line);

    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;

    edgeLayer.appendChild(
      svgElement("rect", {
        x: mx - 16,
        y: my - 13,
        width: 32,
        height: 20,
        rx: 5,
        fill: "#11151A",
        stroke: "#303740",
        "data-edge-id": edge.id
      })
    );

    const label = svgElement("text", {
      x: mx,
      y: my + 1,
      "text-anchor": "middle",
      fill: "#DDE3E7",
      "font-size": "11",
      "font-weight": "700",
      "data-edge-id": edge.id
    });
    label.textContent = edge.weight;
    edgeLayer.appendChild(label);
  });

  graphNodes.forEach(node => {
    let fill = "#252B31";
    let stroke = "#697681";

    if (node.id === startSelect.value) {
      fill = "#2B4B5D";
      stroke = "#73A3BA";
    }
    if (node.id === endSelect.value) {
      fill = "#5A4930";
      stroke = "#E1B85F";
    }
    if (step?.nodeStates?.[node.id] === "visited") {
      fill = "#34475D";
      stroke = "#91A8C2";
    }
    if (step?.nodeStates?.[node.id] === "current") {
      fill = "#8B703C";
      stroke = "#F5C542";
    }
    if (step?.nodeStates?.[node.id] === "path") {
      fill = "#23684F";
      stroke = "#34D399";
    }
    if (node.id === selectedNodeId || node.id === edgeFirstNode) {
      stroke = "#FFFFFF";
    }

    const group = svgElement("g", {
      "data-node-id": node.id,
      tabindex: "0"
    });

    const markerRadius = activeScene ? 20 : 24;
    group.appendChild(
      svgElement("circle", {
        cx: node.x,
        cy: node.y,
        r: markerRadius,
        fill,
        stroke,
        "stroke-width": "3"
      })
    );

    const label = svgElement("text", {
      x: node.x,
      y: node.y + 6,
      "text-anchor": "middle",
      fill: "#F3F5F6",
      "font-size": activeScene ? "17" : "15",
      "font-weight": "800",
      "pointer-events": "none"
    });
    label.textContent = node.id;
    group.appendChild(label);

    nodeLayer.appendChild(group);
  });

  document.getElementById("deleteSelected").disabled = !selectedNodeId && !selectedEdgeId;
}

function buildSteps() {
  const start = startSelect.value;
  const end = endSelect.value;
  if (!start || !end) return;

  const distances = {};
  const previous = {};
  const visited = [];

  graphNodes.forEach(node => {
    distances[node.id] = Infinity;
    previous[node.id] = null;
  });

  distances[start] = 0;
  dijkstraSteps = [];

  const unit = activeScene?.unit || "ум. од.";

  dijkstraSteps.push({
    distances: { ...distances },
    previous: { ...previous },
    visited: [],
    nodeStates: { [start]: "start" },
    edgeStates: {},
    explanation: `Початок у «${findNode(start).label}». Відстань до старту 0 ${unit}, решта — нескінченність.`
  });

  while (visited.length < graphNodes.length) {
    let current = null;
    let minimum = Infinity;

    graphNodes.forEach(node => {
      if (!visited.includes(node.id) && distances[node.id] < minimum) {
        minimum = distances[node.id];
        current = node.id;
      }
    });

    if (!current) break;

    const nodeStates = {};
    visited.forEach(id => {
      nodeStates[id] = "visited";
    });
    nodeStates[current] = "current";

    dijkstraSteps.push({
      distances: { ...distances },
      previous: { ...previous },
      visited: [...visited],
      nodeStates,
      edgeStates: {},
      explanation: `Обрана вершина «${findNode(current).label}» — вона має найменшу поточну відстань ${distances[current]} ${unit}.`
    });

    neighborsOf(current).forEach(neighbor => {
      if (visited.includes(neighbor.id)) return;
      const candidate = Math.round((distances[current] + neighbor.weight) * 100) / 100;
      const edgeStates = { [neighbor.edgeId]: "active" };

      if (candidate < distances[neighbor.id]) {
        distances[neighbor.id] = candidate;
        previous[neighbor.id] = current;

        dijkstraSteps.push({
          distances: { ...distances },
          previous: { ...previous },
          visited: [...visited],
          nodeStates: { ...nodeStates, [neighbor.id]: "current" },
          edgeStates,
          explanation: `Релаксація: шлях до «${findNode(neighbor.id).label}» покращено до ${candidate} ${unit} через «${findNode(current).label}».`
        });
      }
    });

    visited.push(current);

    const visitedStates = {};
    visited.forEach(id => {
      visitedStates[id] = "visited";
    });

    dijkstraSteps.push({
      distances: { ...distances },
      previous: { ...previous },
      visited: [...visited],
      nodeStates: visitedStates,
      edgeStates: {},
      explanation: `«${findNode(current).label}» тепер переглянута. Кращого маршруту до неї вже не може бути за алгоритмом.`
    });

    if (current === end) break;
  }

  const path = [];
  let cursor = end;
  while (cursor) {
    path.unshift(cursor);
    if (cursor === start) break;
    cursor = previous[cursor];
  }

  const finalNodeStates = {};
  visited.forEach(id => {
    finalNodeStates[id] = "visited";
  });
  path.forEach(id => {
    finalNodeStates[id] = "path";
  });

  const finalEdgeStates = {};
  for (let i = 0; i < path.length - 1; i++) {
    const edge = graphEdges.find(
      item =>
        (item.from === path[i] && item.to === path[i + 1]) ||
        (item.to === path[i] && item.from === path[i + 1])
    );
    if (edge) {
      finalEdgeStates[edge.id] = "path";
    }
  }

  dijkstraSteps.push({
    distances: { ...distances },
    previous: { ...previous },
    visited: [...visited],
    nodeStates: finalNodeStates,
    edgeStates: finalEdgeStates,
    explanation:
      distances[end] === Infinity
        ? "Маршрут до фінішу не існує."
        : `Знайдено маршрут: ${path.map(findNodeLabel).join(" → ")}. Загальна вага — ${distances[end]} ${unit}.`
  });

  stepIndex = 0;
  renderStep();
  setStatus("ПОШУК ШЛЯХУ", true);
}

function renderStep() {
  if (!dijkstraSteps.length) {
    buildSteps();
  }
  if (!dijkstraSteps.length) return;

  stepIndex = Math.max(0, Math.min(stepIndex, dijkstraSteps.length - 1));
  const step = dijkstraSteps[stepIndex];
  const unit = activeScene?.unit || "ум. од.";

  document.getElementById("stepCounter").textContent = `${stepIndex + 1} / ${dijkstraSteps.length}`;
  document.getElementById("stepExplanation").textContent = step.explanation;
  document.getElementById("progressBar").style.width = `${((stepIndex + 1) / dijkstraSteps.length) * 100}%`;

  document.getElementById("distanceTable").innerHTML = graphNodes
    .map(node => {
      const distance =
        step.distances[node.id] === Infinity ? "∞" : `${step.distances[node.id]} ${unit}`;
      const via = step.previous[node.id] ? findNodeLabel(step.previous[node.id]) : "—";
      return `<tr><td>${node.label}</td><td>${distance}</td><td>${via}</td></tr>`;
    })
    .join("");

  render();
}

function nextStep() {
  stopAutoplay();
  if (!dijkstraSteps.length) {
    buildSteps();
  } else if (stepIndex < dijkstraSteps.length - 1) {
    stepIndex++;
    renderStep();
  }
  if (stepIndex === dijkstraSteps.length - 1) {
    setStatus("ШЛЯХ ЗНАЙДЕНО");
  }
}

function toggleAutoplay() {
  if (autoplayTimer) {
    stopAutoplay();
    return;
  }
  if (!dijkstraSteps.length) {
    buildSteps();
  }
  document.getElementById("autoplayButton").textContent = "Зупинити";
  const delay = Number(speedSlider.value);

  autoplayTimer = setInterval(() => {
    if (stepIndex >= dijkstraSteps.length - 1) {
      stopAutoplay();
      setStatus("ШЛЯХ ЗНАЙДЕНО");
      return;
    }
    stepIndex++;
    renderStep();
  }, delay);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(30, Math.min(870, ((event.clientX - rect.left) * 900) / rect.width)),
    y: Math.max(30, Math.min(570, ((event.clientY - rect.top) * 600) / rect.height))
  };
}

canvas.addEventListener("pointerdown", event => {
  if (viewMode !== "builder") return;

  const nodeElement = event.target.closest("[data-node-id]");
  const edgeElement = event.target.closest("[data-edge-id]");
  const point = canvasPoint(event);

  if (builderMode === "vertex" && !nodeElement) {
    const number = graphNodes.length + 1;
    const id = `V${number}`;
    graphNodes.push({ id, label: id, x: point.x, y: point.y });
    updateOptions();
    resetAlgorithm();
  } else if (builderMode === "edge" && nodeElement) {
    const id = nodeElement.dataset.nodeId;
    if (!edgeFirstNode) {
      edgeFirstNode = id;
      render();
    } else if (edgeFirstNode !== id) {
      const weight = Number(document.getElementById("edgeWeight").value);
      const exists = graphEdges.some(
        edge =>
          (edge.from === edgeFirstNode && edge.to === id) ||
          (edge.to === edgeFirstNode && edge.from === id)
      );
      if (weight > 0 && !exists) {
        graphEdges.push({
          id: `e${Date.now()}`,
          from: edgeFirstNode,
          to: id,
          weight
        });
        resetAlgorithm();
      }
      edgeFirstNode = null;
      render();
    }
  } else if (builderMode === "drag" && nodeElement) {
    draggingNodeId = nodeElement.dataset.nodeId;
  } else if (nodeElement) {
    selectedNodeId = nodeElement.dataset.nodeId;
    selectedEdgeId = null;
    render();
  } else if (edgeElement) {
    selectedEdgeId = edgeElement.dataset.edgeId;
    selectedNodeId = null;
    render();
  }
});

canvas.addEventListener("pointermove", event => {
  if (!draggingNodeId || viewMode !== "builder") return;
  const point = canvasPoint(event);
  const node = graphNodes.find(item => item.id === draggingNodeId);
  if (node) {
    node.x = point.x;
    node.y = point.y;
    render();
  }
});

canvas.addEventListener("pointerup", () => {
  draggingNodeId = null;
});

document.querySelectorAll(".mode-switcher button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".mode-switcher button").forEach(item => {
      item.classList.remove("active");
    });
    button.classList.add("active");
    document.querySelector(".builder-section").classList.remove("visible");

    if (button.dataset.view === "abstract") loadAbstract();
    if (SCENE_CONFIG[button.dataset.view]) loadScene(button.dataset.view);
    if (button.dataset.view === "builder") loadBuilder();
  });
});

document.querySelectorAll("[data-builder]").forEach(button => {
  button.addEventListener("click", () => {
    builderMode = button.dataset.builder;
    edgeFirstNode = null;
    render();
  });
});

document.getElementById("deleteSelected").addEventListener("click", () => {
  if (selectedNodeId) {
    const index = graphNodes.findIndex(node => node.id === selectedNodeId);
    if (index !== -1) graphNodes.splice(index, 1);
    for (let i = graphEdges.length - 1; i >= 0; i--) {
      if (graphEdges[i].from === selectedNodeId || graphEdges[i].to === selectedNodeId) {
        graphEdges.splice(i, 1);
      }
    }
  } else if (selectedEdgeId) {
    const index = graphEdges.findIndex(edge => edge.id === selectedEdgeId);
    if (index !== -1) graphEdges.splice(index, 1);
  }
  selectedNodeId = null;
  selectedEdgeId = null;
  updateOptions();
  resetAlgorithm();
});

document.querySelectorAll("[data-scenario]").forEach(button => {
  button.addEventListener("click", () => {
    const scenario = button.dataset.scenario;
    if (SCENE_CONFIG[scenario]) {
      document.querySelector(`.mode-switcher [data-view="${scenario}"]`).click();
    } else {
      document.querySelector('.mode-switcher [data-view="abstract"]').click();
      loadAbstract();
      startSelect.value = "A";
      endSelect.value = scenario === "relaxation" ? "F" : "E";
      resetAlgorithm();
    }
  });
});

startSelect.addEventListener("change", resetAlgorithm);
endSelect.addEventListener("change", resetAlgorithm);

document.getElementById("nextStep").addEventListener("click", nextStep);

document.getElementById("previousStep").addEventListener("click", () => {
  stopAutoplay();
  if (dijkstraSteps.length) {
    stepIndex = Math.max(0, stepIndex - 1);
    renderStep();
  }
});

document.getElementById("startOver").addEventListener("click", () => {
  stopAutoplay();
  if (dijkstraSteps.length) {
    stepIndex = 0;
    renderStep();
    setStatus("ПОШУК ШЛЯХУ", true);
  }
});

document.getElementById("resetSteps").addEventListener("click", resetAlgorithm);
document.getElementById("autoplayButton").addEventListener("click", toggleAutoplay);

speedSlider.addEventListener("input", () => {
  document.getElementById("speedValue").textContent = `${speedSlider.value} мс`;
});

const theoryDialog = document.getElementById("theoryDialog");
document.getElementById("theoryButton").addEventListener("click", () => theoryDialog.showModal());
document.getElementById("closeTheory").addEventListener("click", () => theoryDialog.close());

theoryDialog.addEventListener("click", event => {
  if (event.target === theoryDialog) {
    theoryDialog.close();
  }
});

const tourSteps = [
  {
    target: ".canvas-card",
    title: "Полотно графа",
    text: "Тут показано вершини й ребра. Натискайте на точки або перемикайте режими під полотном."
  },
  {
    target: ".mode-switcher",
    title: "Обери сцену",
    text: "Чистий граф відкривається за замовчуванням. Три тематичні сцени додають фото як підкладку."
  },
  {
    target: "#startNode",
    title: "Вкажи маршрут",
    text: "Оберіть початкову вершину у правій панелі."
  },
  {
    target: "#nextStep",
    title: "Запусти крок",
    text: "Кожне натиснення показує вибір вершини та перевірку сусідів."
  },
  {
    target: "#speedSlider",
    title: "Налаштуй темп",
    text: "Слайдер змінює паузу між кроками під час автопрогравання."
  }
];

const tourOverlay = document.getElementById("tourOverlay");
document.body.append(tourOverlay);

let tourIndex = 0;
let tourTarget = null;

function showTourStep() {
  const step = tourSteps[tourIndex];
  if (tourTarget) {
    tourTarget.classList.remove("tour-target");
  }
  tourTarget = document.querySelector(step.target);
  if (tourTarget) {
    tourTarget.classList.add("tour-target");
    tourTarget.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  document.getElementById("tourCount").textContent = `Тур ${tourIndex + 1} / ${tourSteps.length}`;
  document.getElementById("tourTitle").textContent = step.title;
  document.getElementById("tourText").textContent = step.text;
}

function stopTour() {
  if (tourTarget) {
    tourTarget.classList.remove("tour-target");
  }
  tourTarget = null;
  document.getElementById("tourOverlay").hidden = true;
}

document.getElementById("tourButton").addEventListener("click", () => {
  tourIndex = 0;
  document.getElementById("tourOverlay").hidden = false;
  showTourStep();
});

document.getElementById("stopTour").addEventListener("click", stopTour);

document.getElementById("nextTour").addEventListener("click", () => {
  if (tourIndex < tourSteps.length - 1) {
    tourIndex++;
    showTourStep();
  } else {
    stopTour();
  }
});

document.addEventListener("click", event => {
  const overlay = document.getElementById("tourOverlay");
  if (!event.target.closest("#tourOverlay") && !event.target.closest("#tourButton") && !overlay.hidden) {
    stopTour();
  }
});

document.addEventListener("keydown", event => {
  const tag = event.target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

  if (event.key === "h" || event.key === "H" || event.key === "?") {
    event.preventDefault();
    if (!theoryDialog.open) {
      theoryDialog.showModal();
    }
  }

  if (event.key === "Escape" && !document.getElementById("tourOverlay").hidden) {
    stopTour();
  }
});

loadAbstract();