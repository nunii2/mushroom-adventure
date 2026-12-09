struct VertexInput {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) tangent: vec3f,
}

struct SkinnedVertexInput {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) tangent: vec3f,
    @location(4) joints: vec4u,
    @location(5) weights: vec4f
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) uv: vec2f,
    @location(1) worldPosition: vec3f,
    @location(2) normal: vec3f,
}

struct Camera {
    view: mat4x4f,
    projection: mat4x4f
}

struct Model {
    matrix: mat4x4f,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var<uniform> model: Model;
@group(2) @binding(0) var<uniform> color: vec4f;
@group(2) @binding(1) var baseTexture: texture_2d<f32>;
@group(2) @binding(2) var textureSampler: sampler;
@group(3) @binding(0) var<storage, read> jointMatrices: array<mat4x4f>;

@vertex
fn vertex(input:VertexInput) -> VertexOutput {
    
    let worldPosition = model.matrix * vec4f(input.position, 1.0);

    var output: VertexOutput;
    output.position = camera.projection * camera.view * worldPosition;
    output.uv = input.uv; 

    // transform normal with model matrix
    output.normal = normalize((model.matrix * vec4f(input.normal, 0.0)).xyz); 
    output.worldPosition = worldPosition.xyz;

    return output;
}

@vertex
fn vertexSkinned(input: SkinnedVertexInput) -> VertexOutput {

    let skin =
        input.weights.x * jointMatrices[input.joints.x] +
        input.weights.y * jointMatrices[input.joints.y] +
        input.weights.z * jointMatrices[input.joints.z] +
        input.weights.w * jointMatrices[input.joints.w];

    let skinnedPosition = skin * vec4f(input.position, 1.0);

    let worldPosition = model.matrix * skinnedPosition;

    // transform normal with skinning matrix
    let skinNormal = mat3x3f(skin[0].xyz, skin[1].xyz, skin[2].xyz) * input.normal;

    let worldNormal = normalize((model.matrix * vec4f(skinNormal, 0.0)).xyz);

    var output: VertexOutput;
    output.position = camera.projection * camera.view * worldPosition;
    output.uv = input.uv;
    output.worldPosition = worldPosition.xyz;
    output.normal = worldNormal;

    return output;  

}

@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4f {

    // consult the labs if confused
    let materialColor = textureSample(baseTexture, textureSampler, input.uv);
    let lightColor = vec3(1.0, 1.0, 1.0);
    let lightPosition = vec3(-1.0, 6.0, 1.0); // change light position here

    // direction from surface to light, similar to what we did in the labs
    let L = normalize(lightPosition - input.worldPosition);
    let N = normalize(input.normal); // surface normal

    let distance = length(lightPosition - input.worldPosition);
    let attenuation = 1.0 / (distance * distance);
    let lightIntensity = 23 * lightColor * attenuation;
    let lambertFactor = max(dot(L, N), 0.0) * lightIntensity;
    
    let ambient = 0.4;
    let ambientColor = vec3(1.0, 1.0, 1.0);
    let ambientFactor = ambient * ambientColor;
    return vec4f(materialColor.rgb * lightColor * (lambertFactor + ambientFactor), materialColor.a);

    //graphical effects - glowing mushrooms
    //particles - fireflies npr.
    //instance the trees 
}