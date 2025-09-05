// 
// a06.js
// Skeleton code for CSC544 Assignment 06, Spring 2025
// Joshua A. Levine <josh@arizona.edu>
//
// This implements vector field visualization techniques and relies on
// flowvis.js to perform the data loading of vector fields in VTK's .vti
// format.
//
// It expects a a div with id 'vfplot' to where the vector field will be
// visualized
//




////////////////////////////////////////////////////////////////////////
// Global variables and helper functions


//this variable will hold the vector field upon loading
let vf = null;

//variables for the svg canvas
let svg = null;
let width = 1000;
let height = 1000;
let padding = 20;
let gridStep = 20;

// glyph-specific options
let glyphSize = 50;

// streamline-specific options

let scaleX = d3.scaleLinear();
let scaleY = d3.scaleLinear();
let scaleMagnitude = d3.scaleLinear();
let scaleColor = null;

let useRandomSeed = false;
let useStreamlines = true;

/*
Notes:
  * Numerical integration from lectures on Apr 10 and 15
  * vf.bounds[0], vf.bounds[1]: min and max x-coordinate
  * vf.bounds[2], vf.bounds[3]: min and max y-coordinate
  * vf.range[0], vf.range[1]:   min and max magnitude of vector field
*/

////////////////////////////////////////////////////////////////////////
// Visual Encoding portion that handles the d3 aspects

// Function to create the d3 objects
function initializeSVG() {
  //Since we will call this function multiple times, we'll clear out the
  //svg if it exists
  if (svg != null) {
    svg.remove()
  }

  //vf.bounds will report the units of the vector field
  //use aspect ratio to update width/height
  let aspectRatio = (vf.bounds[3]-vf.bounds[2]) / (vf.bounds[1]-vf.bounds[0]);
  height = width * aspectRatio;

  //Initialize the SVG canvas
  svg = d3.select("#vfplot")
    .append("svg")
    .attr("id", "vfcanvas")
    .attr("width", width + padding * 2)
    .attr("height", height + padding * 2);


  // Create scales for x, y, color and magnitude
  scaleX.domain([vf.bounds[0], vf.bounds[1]]).range([padding, width + padding]);
  scaleY.domain([vf.bounds[2], vf.bounds[3]]).range([height + padding, padding]);
  scaleMagnitude.domain([0, vf.range[1]]);
  scaleColor = d3.scaleSequential(vf.range, d3.interpolateRdBu);

  // append axes  
  svg.append("g")
      .attr("transform", `translate(0, ${height + padding})`)
      .call(d3.axisBottom().scale(scaleX));
  
  svg.append("g")
      .attr("transform", `translate(${padding}, 0)`)
      .call(d3.axisLeft().scale(scaleY));

  // draw either glyphs or streamlines, based on user selection
  let gridPos;
  if (useRandomSeed) {
    gridPos = genRandomSeeds();
  }
  else {
    gridPos = genUniformSeeds();
  }

  if (useStreamlines) {
    drawStreamlines(gridPos);
  }
  else {
    drawGlyphs(gridPos);
  }
}

/* given a list of points in vector field space, draw glyphs */
function drawGlyphs(gridPos) {

  /* compute delta vector from starting positions */
  let deltas = [];
  gridPos.forEach(function(startPos) {
    deltas.push(vf.interpolate(startPos[0], startPos[1]));
  });
  
  let magnitudes = [];
  deltas.forEach((d) => magnitudes.push(Math.sqrt(d[0]*d[0] + d[1]*d[1])));
  let magnitudeRange = [Math.min(...magnitudes), Math.max(...magnitudes)];
  
  /* build color scales - larger deltas appear closer to red */
  scaleColor = d3.scaleSequential(magnitudeRange, d3.interpolateRdBu);


  /* scale glyphs such that the max delta corresponds to the defined glyphSize */
  let glyphScale = d3.scaleLinear([0, vf.range[1]], [0, glyphSize]);
  
  let vertices = [];
  deltas.forEach(function(d, i) {
    /* in vector field space */
    let startPos = gridPos[i];
    // let endPos = [startPos[0] + d[0], startPos[1] + d[1]];
    
    /* map to screen space */
    let vecStart = [scaleX(startPos[0]), scaleY(startPos[1])];
    let vecEnd = [
      vecStart[0] + glyphScale(d[0]),
      vecStart[1] + glyphScale(d[1])
    ];
    vertices.push([vecStart, vecEnd]);
  });

  d3.select("#vfcanvas")
    .selectAll(".glyph-start")
    .data(vertices)
    .enter()
    .append("circle")
    .attr("class", "glyph-start")
    .attr("cx", (pos) => pos[0][0])
    .attr("cy", (pos) => pos[0][1])
    .attr("r", 2)
    .attr("fill", "black")

  d3.select("#vfcanvas")
    .selectAll(".glyph-line")
    .data(vertices)
    .enter()
    .append("line")
    .attr("x1", (pt) => pt[0][0])
    .attr("y1", (pt) => pt[0][1])
    .attr("x2", (pt) => pt[1][0])
    .attr("y2", (pt) => pt[1][1])
    .attr("stroke", (v, i) => d3.rgb(scaleColor(magnitudes[i])))
    .attr("stroke-width", "2px")
}

function drawStreamlines(gridPos) {
  // svg

  /* Compute paths from the starting grid */
  let paths = [];
  gridPos.forEach(function(pos) {
    let curPath = [pos];
    let steps = rk4Integrate(pos, 0.5, 5);
    curPath = curPath.concat(steps);

    /* convert from data space to screen space */
    for (let i = 0; i < curPath.length; ++i) {
      curPath[i][0] = scaleX(curPath[i][0]);
      curPath[i][1] = scaleY(curPath[i][1]);
    }

    paths.push(curPath);
  });

  /* 
    Create a simple red-blue color scale
    where red = shortest path, blue = longest path
  */
  let minPathLength = Infinity;
  let maxPathLength = -Infinity;
  let pathLengths = [];
  paths.forEach(function(path) {
    let length = 0;
    for (let i = 0; i < path.length - 1; i++) {
      let dx = path[i+1][0] - path[i][0];
      let dy = path[i+1][1] - path[i][1];
      length += Math.sqrt(dx*dx + dy*dy);
    }
    pathLengths.push(length);
    minPathLength = Math.min(minPathLength, length);
    maxPathLength = Math.max(maxPathLength, length);
  });

  scaleColor = d3.scaleSequential([minPathLength, maxPathLength], d3.interpolateRdBu);

  d3.select("#vfcanvas")
    .selectAll(".streamline-start")
    .data(gridPos)
    .enter()
    .append("circle")
    .attr("class", "glyph-start")
    .attr("cx", (pos) => scaleX(pos[0]))
    .attr("cy", (pos) => scaleY(pos[1]))
    .attr("r", 2)
    .attr("fill", "black")

  // let context = 
  let curveGenerator = d3.line()
                          .curve(d3.curveCardinal)
                          .x((p) => p[0])
                          .y((p) => p[1]);

  d3.select("#vfcanvas")
    .selectAll(".streamline-paths")
    .data(paths)
    .enter()
    .append("path")
    .attr("d", (path) => curveGenerator(path))
    .attr("stroke", (d, i) => scaleColor(pathLengths[i]))
    .attr("stroke-width", "1px")
    
}

function rk4Integrate(x, dt, numSteps) {
  let path = [];
  for (let i = 0; i < numSteps; ++i) {
    let steps = rk4Steps(x, dt);
    let nextStep = rk4Accumulate(steps);
    nextStep[0] += x[0];
    nextStep[1] += x[1];
    path.push(nextStep);

    if (steps.length < 4) {
      return path;
    }
  }
  return path;
}

/* 
  Given a starting position x, and 
*/
function rk4Steps(x, dt) {
  /* NOTE: interpolate() returns (0, 0) outside of the canvas */
  let weights = [1, 2, 2, 1];
  let steps = [];

  /*
    k1 = v(x(t) +  0 / 1) * dt
    k2 = v(x(t) + k1 / 2) * dt
    k3 = v(x(t) + k2 / 2) * dt
    k4 = v(x(t) + k3 / 1) * dt

    in other words: step = v(x + prev / weights[i-1]) * dt
  */

  for (let i = 0; i < weights.length; ++i) {
    let cur = [x[0], x[1]];
    if (i != 0) {
      let prev = steps[i - 1];
      cur[0] += (prev[0] / weights[i - 1]);
      cur[1] += (prev[1] / weights[i - 1]);
    }

    let v = vf.interpolate(cur[0], cur[1]);
    v[0] *= dt;
    v[1] *= dt;

    /* if the current starting position sends us out of bounds, bail out */
    if (v[0] == 0 && v[1] == 0) {
      return steps;
    }
    steps.push(v);
  }

  return steps;
}

/*
  x(t + dt) = 1/6(k1 + 2k2 + 2k3 + k4)
  @param steps: array of up to 4x 2-dimensional vectors

  @return: the RK4 weighted average of these steps
*/
function rk4Accumulate(steps) {
  let weights = [1, 2, 2, 1];
  let cumWeights = 0;
  let nextStep = [0, 0];

  if (steps.length == 0) {
    return nextStep;
  }

  steps.forEach(function(step, i) {
    nextStep[0] += (step[0] * weights[i]);
    nextStep[1] += (step[1] * weights[i]);

    cumWeights += weights[i];
  });

  if (cumWeights > 0) {
    nextStep[0] /= cumWeights;
    nextStep[1] /= cumWeights;
  }

  return nextStep;
}

////////////////////////////////////////////////////////////////////////
// Function to read data

// Function to process the upload
function upload() {
  if (input.files.length > 0) {
    let file = input.files[0];
    // console.log("You chose", file.name);

    let fReader = new FileReader();
    fReader.readAsArrayBuffer(file);

    fReader.onload = function(e) {
      let fileData = fReader.result;

      //load the .vti data and initialize volren
      vf = parseVTKFile(fileData);

      initializeSVG();
    }
  }
}

// Attach upload process to the loadData button
var input = document.getElementById("loadData");
input.addEventListener("change", upload);


////////////////////////////////////////////////////////////////////////
// Functions to respond to selections

/* 
Buttons + callbacks to switch between seeding algorithms
and visualization styles
*/

d3.select("#topbar")
  .append("button")
  .text("Flow: Glyphs")
  .on("click", function(event, d) {
    if (useStreamlines === true) {
      useStreamlines = false;
      initializeSVG();
    }
  });
d3.select("#topbar")
  .append("button")
  .text("Flow: Streamlines")
  .on("click", function(event, d) {
    if (useStreamlines === false) {
      useStreamlines = true;
      initializeSVG();
    }
  });
d3.select("#topbar")
  .append("button")
  .text("Seeding: Uniform")
  .on("click", function(event, d) {
    if (useRandomSeed === true) {
      useRandomSeed = false;
      initializeSVG();
    }
  });
d3.select("#topbar")
  .append("button")
  .text("Seeding: Random")
  .on("click", function(event, d) {
    useRandomSeed = true;
    initializeSVG();
  });

/* 
  Generate a list of seeds
  such that, when drawn on the canvas, the seeds form an approximately
  square grid
*/
function genUniformSeeds() {
  let numTicksX = 50;
  let numTicksY = Math.round(height * numTicksX / width);
  let ticksX = d3.ticks(vf.bounds[0], vf.bounds[1], numTicksX);
  let ticksY = d3.ticks(vf.bounds[2], vf.bounds[3], numTicksY);

  let gridPos = [];
  ticksX.forEach(function(x) {
    ticksY.forEach(function(y) {
      gridPos.push([x, y]);
    })
  });

  return gridPos;
}

/* 
  Generate a random list of seeds
  The number of seeds generated will be twice the number of seeds
  generated using genUniformSeeds()
*/
function genRandomSeeds() {
  let seedScaleX = d3.scaleLinear([0, 1], [vf.bounds[0], vf.bounds[1]]);
  let seedScaleY = d3.scaleLinear([0, 1], [vf.bounds[2], vf.bounds[3]]);

  let numTicksX = 50;
  let numTicksY = Math.round(height * numTicksX / width);

  let seeds = [];
  for (let i = 0; i < numTicksX * numTicksY * 2; ++i) {
    seeds.push([seedScaleX(Math.random()), seedScaleY(Math.random())]);
  }

  return seeds;
}