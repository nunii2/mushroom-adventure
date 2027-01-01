struct VertexInput {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) tangent: vec3f, //3
}

struct SkinnedVertexInput {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) tangent: vec3f, //4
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
@group(0) @binding(1) var<uniform> u_time: f32; //I need this to implement the animated shader. And since it's global date of all the scene as the camera I added to group 0. 
@group(0) @binding(2) var shadowTexture: texture_depth_2d; 
@group(0) @binding(3) var shadowSampler: sampler_comparison;
@group(0) @binding(4) var<uniform> lightViewProj: mat4x4f;
@group(1) @binding(0) var<uniform> model: Model;
@group(2) @binding(0) var<uniform> color: vec4f;
@group(2) @binding(1) var baseTexture: texture_2d<f32>;
@group(2) @binding(2) var textureSampler: sampler;
@group(3) @binding(0) var<storage, read> jointMatrices: array<mat4x4f>;

@vertex
fn vertex(input:VertexInput) -> VertexOutput {
    
    let worldPosition = model.matrix * vec4f(input.position, 1.0);

    // Defind the wind and implementet to the position of the objects
    let height = clamp(worldPosition.y, 0.0, 20.0);
    let windStrength = height * height * 0.015;

    let windX = (
        sin(u_time * 1.1 + worldPosition.x * 0.4 + worldPosition.z * 0.4)
        + sin(u_time * 3.8 + worldPosition.x * 2.5 + worldPosition.y * 1.5) * 0.25
    ) * windStrength;

    let windZ = (
        cos(u_time * 0.9 + worldPosition.x * 0.3 + worldPosition.z * 0.5) * 0.6
        + sin(u_time * 3.2 + worldPosition.z * 2.0 + worldPosition.y * 1.5) * 0.2
    ) * windStrength;    
    
    var windPosition = worldPosition;
    windPosition.x += windX;
    windPosition.z += windZ;

    var output: VertexOutput;
    output.position = camera.projection * camera.view * windPosition;
    output.uv = input.uv; 

    // ransform normal with model matrix
    output.normal = normalize((model.matrix * vec4f(input.normal, 0.0)).xyz);
    output.worldPosition = windPosition.xyz;

    return output;
}

@vertex 
fn vertexSkinned(input: SkinnedVertexInput) -> VertexOutput {

    let skin =
        input.weights.x * jointMatrices[input.joints.x] +
        input.weights.y * jointMatrices[input.joints.y] +
        input.weights.z * jointMatrices[input.joints.z] +
        input.weights.w * jointMatrices[input.joints.w];

    let breath = sin(u_time * 2.5);
    let breatheY = 1.0 + breath * 0.015;   // Breath vertically
    let breatheXZ = 1.0 + breath * 0.035; // Breath horitzontally

    let skinnedPosition = skin * vec4f(input.position, 1.0);

    let breathPosition = vec4f(skinnedPosition.x * breatheXZ, skinnedPosition.y * breatheY, skinnedPosition.z * breatheXZ, 1.0);

    let worldPosition = model.matrix * breathPosition;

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

fn cameraPosition() -> vec3f {
    let R = mat3x3f(camera.view[0].xyz, camera.view[1].xyz, camera.view[2].xyz);
    let t = camera.view[3].xyz;
    return -(transpose(R) * t);
}

fn calculateShadow(worldPos: vec3f, normal: vec3f, lightDir: vec3f) -> f32 {
    let posFromLight = lightViewProj * vec4f(worldPos, 1.0);
    let projCoords = posFromLight.xyz / posFromLight.w;

    let shadowUV = vec2f(
        projCoords.x * 0.5 + 0.5,
        projCoords.y * -0.5 + 0.5
    );
    let currentDepth = projCoords.z;

    if (shadowUV.x < 0.0 || shadowUV.x > 1.0 || shadowUV.y < 0.0 || shadowUV.y > 1.0 || currentDepth > 1.0) {
        return 1.0;
    }

    let bias = max(0.005 * (1.0 - dot(normal, lightDir)), 0.001);

    // PCF 3x3
    var shadow = 0.0;
    let texelSize = 1.0 / vec2f(textureDimensions(shadowTexture));
    for (var x = -1; x <= 1; x++) {
        for (var y = -1; y <= 1; y++) {
            let offset = vec2f(f32(x), f32(y)) * texelSize;
            shadow += textureSampleCompareLevel(
                shadowTexture,
                shadowSampler,
                shadowUV + offset,
                currentDepth - bias
            );
        }
    }
    return shadow / 9.0;
}


// ADDED
@group(2) @binding(3) var normalTexture: texture_2d<f32>;

fn perturbNormal(N: vec3f, p: vec3f, uv: vec2f, mapN: vec3f) -> vec3f {
    // negated because screen y points down in WebGPU
    let dp1 = dpdx(p);
    let dp2 = -dpdy(p);
    let duv1 = dpdx(uv);
    let duv2 = -dpdy(uv);

    let a = cross(dp2, N);
    let b = cross(N, dp1);
    let T = a * duv1.x + b * duv2.x;   // direction of increasing u
    let B = a * duv1.y + b * duv2.y;   // direction of increasing v

    let scale = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    // -B because glTF normal maps have green pointing towards decreasing v
    return normalize(mat3x3f(T * scale, -B * scale, N) * mapN);
}

@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4f {

    // consult the labs if confused
    let texel = textureSample(baseTexture, textureSampler, input.uv);

    let materialColor = texel * color;
    if (materialColor.a < 0.5) { //transparent, za travo
        discard;
    }

    if (abs(color.a - 0.99) < 0.001) { //orb
        let n = normalize(input.normal);
        let v = normalize(cameraPosition() - input.worldPosition);
        let facing = max(dot(n, v), 0.0);
        // pale centre, deeper blue at the edge
        let glow = mix(vec3f(0.12, 0.42, 1.0), color.rgb, pow(facing, 1.5));
        return vec4f(glow * 3.0, 1.0);
    }
        // warm lamp by the house
    let lightColor = vec3f(1.0, 0.6, 0.25);
    let lightPosition = vec3f(-1.0, 6.0, 1.0);

    let L = normalize(lightPosition - input.worldPosition);
    // let N = normalize(input.normal);  COMMENT BACK
    var mapN = textureSample(normalTexture, textureSampler, input.uv).xyz * 2.0 - 1.0;
    mapN = vec3f(mapN.xy * 0.5, mapN.z);
    //let N = perturbNormal(normalize(input.normal), input.worldPosition, input.uv, mapN);
    let N = normalize(input.normal);
    let V = normalize(cameraPosition() - input.worldPosition);
    let R = reflect(-L, N);

    let distance = length(lightPosition - input.worldPosition);
    let attenuation = 1.0 / (distance * distance);
    let lightIntensity = 30.0 * lightColor * attenuation;
    let diffuse = max(dot(L, N), 0.0) * lightIntensity;

    // moonlight comes from one direction, so it is the same everywhere
    let moonDirection = normalize(vec3f(-0.4, 1.0, 0.3));
    let moonLight = max(dot(N, moonDirection), 0.0) * vec3f(0.08, 0.12, 0.25);

    // dark blue ambient light
    let ambient = vec3f(0.04, 0.06, 0.14);

    // specular
    let ks = 0.3;
    let p = 20.0;
    var specular = vec3f(0.0);
    if (dot(N, L) > 0.0) {
        specular = ks * pow(max(dot(R, V), 0.0), p) * lightIntensity;
    }

    let colorPixel = materialColor.rgb * (diffuse + moonLight + ambient) + specular;

    //SHADOWS 
    // SORRY AINA UNA HERE I HAD TO COMMENT THIS ONE OUT BECAUSE I HAD PROBLEMS WITH MAKIGN THE NIGHT VIBE
    //let shadow = calculateShadow(input.worldPosition, N, L);

    //let colorPixel = materialColor.rgb * (ambient + diffuse * shadow) + specular * shadow; //PHONG LIGHT MODEL 


    // FOG 
    // https://webcodingcenter.com/webgl/specular-lighting-and-fog--linear-and-exponential-fog.html
    let pixelDistance = length(cameraPosition() - input.worldPosition);
    let fogDensity = 0.02;
    //let fogColor: vec3<f32> = vec3f(0.93,0.91,0.87); 
    let fogColor = vec3f(0.008, 0.012, 0.035);
    let f = clamp(exp(-pow(pixelDistance * fogDensity, 2.0)),0.0,1.0);

    let rgb_fog: vec3<f32> = mix(fogColor,colorPixel,f);  

    return vec4f(rgb_fog, materialColor.a);
}