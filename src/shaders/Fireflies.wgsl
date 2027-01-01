struct Firefly {
    position: vec3f,
    phase: f32,      // random offset, so they don't move or blink in sync
    velocity: vec3f,
    size: f32,
    home: vec3f,     // point the firefly hovers around
    blinkSpeed: f32,
}

struct Params {
    player: vec3f,
    dt: f32,
    time: f32,
}

struct Camera {
    view: mat4x4f,
    projection: mat4x4f,
}

@group(0) @binding(0) var<storage, read_write> particles: array<Firefly>; 
@group(0) @binding(1) var<storage, read> drawParticles: array<Firefly>;   
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var<uniform> camera: Camera;

@compute @workgroup_size(64)
fn simulate(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= arrayLength(&particles)) { return; }

    var p = particles[i];
    let dt = params.dt;
    let t = params.time; // total time

    let wander = vec3f(
        sin(t * 1.3 + p.phase) + sin(t * 2.9 + p.phase * 3.1),
        sin(t * 1.9 + p.phase * 1.7) * 0.6,
        cos(t * 1.1 + p.phase * 2.3) + cos(t * 3.3 + p.phase)
    );

    let pull = (p.home - p.position) * 0.5;

    let acceleration = wander * 0.7 + pull;
    p.velocity += acceleration * dt;

    p.velocity *= exp(-1.2 * dt); //drag
    p.position += p.velocity * dt;
    p.position.y = max(p.position.y, 0.15);

    // Save updated particle.
    particles[i] = p;
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) corner: vec2f,
    @location(1) glow: f32,
}

@vertex
fn vertexMain(
    @builtin(vertex_index) v: u32,
    @builtin(instance_index) i: u32
) -> VertexOutput {
    var corners = array<vec2f, 6>(
        vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
        vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
    );
    let p = drawParticles[i];
    let corner = corners[v];

    var viewPos = camera.view * vec4f(p.position, 1.0);
    viewPos = vec4f(viewPos.xy + corner * p.size, viewPos.zw);

    let blink = 0.5 + 0.5 * sin(params.time * p.blinkSpeed + p.phase);

    var out: VertexOutput;
    out.position = camera.projection * viewPos;
    out.corner = corner;
    out.glow = 0.15 + 0.85 * blink * blink * blink;
    return out;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
    let d = length(input.corner);
    if (d > 1.0) { discard; }

    let halo = (1.0 - d) * (1.0 - d);
    let core = smoothstep(0.35, 0.0, d);

    // values above 1.0 are picked up by the bloom in PostProcess.wgsl
    let color = vec3f(0.65, 1.0, 0.2) * min(halo * 0.6 + core, 0.9) * input.glow;
    return vec4f(color, 1.0);
}
