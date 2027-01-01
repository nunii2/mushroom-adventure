struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) uv: vec2f,
}

// In order for the shader to affect every pixel of the screen we need the vertex shader to cover all the screen. We achave that defining a triangle big enough to cover all the screen. 
@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    var pos = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f( 3.0, -1.0), vec2f(-1.0,  3.0));
    var uv = array<vec2f, 3>(vec2f(0.0, 1.0), vec2f(2.0, 1.0), vec2f(0.0, -1.0));
    var out: VertexOutput; 
    out.position = vec4f(pos[vertexIndex], 0.0, 1.0); // We convert each coordinate position coordinate into a vec4 in order to have it in screen coordinates. 
    out.uv = uv[vertexIndex]; //and associate each position with its uv coordinate. 
    return out;
}

@group(0) @binding(0) var baseTexture: texture_2d<f32>; //final screen
@group(0) @binding(1) var textureSampler: sampler; // to read it
@group(0) @binding(2) var depthTexture: texture_depth_multisampled_2d; // MSAA depth

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
    // let colorPixel = textureSample(baseTexture, textureSampler, input.uv).rgb;
    let texSize = vec2f(textureDimensions(baseTexture));
    let direcctionsArray = array<vec2f, 8>(vec2f( 1.0,  0.0), vec2f(-1.0,  0.0), vec2f( 0.0,  1.0), vec2f( 0.0, -1.0), vec2f( 0.7,  0.7), vec2f(-0.7,  0.7), vec2f( 0.7, -0.7), vec2f(-0.7, -0.7)); // Around a pixel

    // https://photographylife.com/what-is-depth-of-field
    // https://www.webgpu.net/en/guides/depth/
    // Depth of field, I need the depth texture
    let pixelCoords = vec2i(input.position.xy);
    let rawDepth = textureLoad(depthTexture, pixelCoords, 0); // Mostra 0 del MSAA

    // Ajusta aquests 3 valors segons el near/far de la teva càmera:
    // let focusDepth = textureLoad(depthTexture, vec2i(texSize * 0.5), 0); // Distància que vols nítida (sol estar entre 0.85 i 0.99)
    let focusDepth = 0.985;
    let focusRange = 0.008; // Marge de nitidesa al voltant del focus
    let maxBlur = 5.0;     // Radi màxim del desenfocament en píxels

    let blurAmount = clamp((abs(rawDepth - focusDepth) - focusRange) / focusRange, 0.0, 1.0);
    let dofOffset = (blurAmount * maxBlur) / texSize;

    var dofColor = vec3f(0.0);
    for (var i = 0; i < 8; i++) {
        dofColor += textureSampleLevel(baseTexture, textureSampler, input.uv + direcctionsArray[i] * dofOffset, 0.0).rgb;
    }
    let colorPixel= dofColor / 8.0; // Substituïm el color base pel color desenfocat

    
    // Blooming
    // https://developer.playcanvas.com/user-manual/graphics/posteffects/legacy/bloom/
    var bloom = vec3f(0.0); // To add the light of the pixels around. 
    let offset = 0.01; // space to apply the bloom around the bright object.  

    for (var i = 0; i < 8; i++) {
        let sampleColor = textureSample(baseTexture, textureSampler, input.uv + direcctionsArray[i] * offset).rgb;
        
        // Brightness of one of the pixels next to the pixel 
        let brightness = max(sampleColor.r, max(sampleColor.g, sampleColor.b));
        
        if (brightness > 1.0) {
            bloom += sampleColor;
        }
    }
    bloom = bloom / 8.0; // becouse is the average of the bright of the 8 pixels around if not the surroundings are the same as the light of the object. 
    
    /*
    var bloom = vec3f(0.0);
    var totalWeight = 0.0;
    let radius = 0.025 * texSize.y; // halo size in pixels

    for (var i = 0; i < 48; i++) {
        let t = (f32(i) + 0.5) / 48.0;
        let angle = f32(i) * 2.39996; // golden angle
        let offset = vec2f(cos(angle), sin(angle)) * sqrt(t) * radius / texSize;
        let sampleColor = textureSampleLevel(baseTexture, textureSampler, input.uv + offset, 0.0).rgb;
        let weight = 1.0 - t;

        if (max(sampleColor.r, max(sampleColor.g, sampleColor.b)) > 1.0) {
            bloom += sampleColor * weight;
        }
        totalWeight += weight;
    }
    bloom /= totalWeight;*/
    let brightPixelColor = colorPixel + bloom * 1.0;
    
    // https://en.wikipedia.org/wiki/Tone_mapping 
    // https://www.archivinci.com/es/blogs/what-is-tone-mapping
    // Tone Mapping
    var finalColor = brightPixelColor / (brightPixelColor + vec3f(1.0));

    // https://ca.wikipedia.org/wiki/Correcci%C3%B3_gamma
    // https://www.cambridgeincolour.com/tutorials/gamma-correction.htm 
    // https://en.wikipedia.org/wiki/Gamma_correction
    // Gamma Correction
    finalColor = pow(max(finalColor, vec3f(0.0)), vec3f(1.0 / 2.2)); // gamma == 2.2

    

    // Contour 
    // https://www.youtube.com/watch?v=prMiGCpOvzM
    // let step = 1.0 / texSize; // 1 píxel de distància
    // let edgeThreshold = 0.1;  // Quant de diferent ha de ser per considerar-se una vora

    // // Reutilitzem les 8 direccions (o només 4 si vols que vagi el doble de ràpid)
    // var isEdge = false;
    // for (var i = 0; i < 8; i++) {
    //     let neighborColor = textureSampleLevel(baseTexture, textureSampler, input.uv + direcctionsArray[i] * step, 0.0).rgb;        
    //     let diff = length(colorPixel - neighborColor);

    //     if (diff > edgeThreshold) {
    //         isEdge = true;
    //         break; // Ja hem trobat un veí molt diferent, no cal mirar la resta!
    //     }
    // }

    // if (isEdge) {
    //     finalColor = vec3f(0.0); // Pintem el contorn de negre
    // }

    // return vec4f(vec3f(blurAmount),1.0);
    // return vec4f(vec3f(rawDepth), 1.0);
    return vec4f(finalColor, 1.0);
}