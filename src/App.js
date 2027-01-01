import { KeeperHands } from './player/KeeperHands.js';
import { Boatman } from './world/boat/Boatman.js';
import { Vector3, Euler, Color, MathUtils, Mesh } from './engine/index.js';
import { GPU } from './engine/gpu/GPU.js';
import { SunShadows } from './engine/render/Shadows.js';
import { FrameUniforms } from './engine/render/Frame.js';
import { configurePreview } from './xr/PreviewOptions.js';
import { configureSeaPreview } from './weather/SeaWeatherState.js';
import { SeaWeather, stationShelter } from './weather/SeaWeather.js';
import { ExtremeSea } from './weather/ExtremeSea.js';
import { SeaDread } from './weather/SeaDread.js';
import { gustAt } from './weather/Gust.js';
import { CliffSurge } from './ocean/CliffSurge.js';
import { CoastalSurge } from './ocean/CoastalSurge.js';

import { Engine } from './core/Engine.js';
import { Input } from './core/Input.js';
import { configureMobile } from './mobile/MobileOptions.js';
import { CDLOD } from './core/CDLOD.js';
import { G } from './core/Globals.js';
import { Profiler } from './core/Profiler.js';
import { AdaptiveResolution, FrameTimer } from './core/AdaptiveResolution.js';
import { SceneWarmup, stageArrivalWarmup } from './core/SceneWarmup.js';
import { SceneRenderer, LAYERS } from './core/SceneRenderer.js';
import { DEPTH_FORMAT } from './engine/render/SceneRenderer.js';
import { installDebugViews } from './core/DebugViews.js';

import { Atmosphere, SUN_ILLUMINANCE } from './sky/Atmosphere.js';
import { Sky } from './sky/Sky.js';
import { Setting } from './sky/Setting.js';
import { StyleDirector } from './style/StyleDirector.js';
import { Clouds } from './sky/Clouds.js';
import { SkyProClouds } from './sky/SkyProClouds.js';
import { Environment } from './sky/Environment.js';

import { TerrainData } from './world/TerrainData.js';
import { loadFlannanData } from './world/flannan/FlannanData.js';
import { FlannanTerrainData } from './world/flannan/FlannanTerrain.js';
import { FlannanSward, SWARD, QUEST_SWARD } from './world/flannan/Sward.js';
import { buildStation, assembleStation, STATION, TOWER, ROOM } from './world/flannan/Station.js';
import { KITCHEN, BERTH } from './world/flannan/NextRooms.js';
import { loadInteriorArchive } from './world/flannan/InteriorArchive.js';
import { loadWeatherInstruments } from './world/flannan/WeatherInstruments.js';
import { Lamp } from './station/Lamp.js';
import { HandLamp } from './station/HandLamp.js';
import { Beams } from './station/Beams.js';
import { FarShore, CURVATURE } from './world/flannan/FarShore.js';
import { TerrainGPU } from './world/TerrainGPU.js';
import { Terrain } from './world/Terrain.js';
import { computeShoreField } from './world/ShoreField.js';
import { WORLD } from './world/WorldLayout.js';
import { Colliders } from './world/Colliders.js';
import { Village } from './world/Village.js';
import { Reef } from './world/Reef.js';
import { BoatModel } from './world/BoatModel.js';
import { BoatArrival } from './story/BoatArrival.js';
import { Rocks } from './world/Rocks.js';
import { Debris } from './world/Debris.js';
import { Wildlife } from './world/wildlife/Wildlife.js';
import { RevealGulls } from './story/RevealGulls.js';
import { WinterEcology } from './world/flannan/WinterEcology.js';
import { Whale } from './world/marine/Whale.js';

import { OceanFFT } from './ocean/OceanFFT.js';
import { WaterSurface } from './ocean/WaterSurface.js';
import { WaterMaterial } from './ocean/WaterMaterial.js';
import { createFoamTexture } from './ocean/FoamTexture.js';
import { ShoreWaves } from './ocean/ShoreWaves.js';
import { ShoreSim } from './ocean/ShoreSim.js';
import { Caustics } from './ocean/Caustics.js';
import { installUnderwaterLighting } from './ocean/UnderwaterLighting.js';
import { RefractionPass } from './ocean/RefractionPass.js';
import { installGroundBounce } from './materials/GroundBounce.js';
import { LocalLights, addVillageLights, addBoatLights } from './materials/LocalLights.js';
import { WaterQuery } from './ocean/WaterQuery.js';
import { Breakers } from './ocean/Breakers.js';
import { SurfFoam } from './ocean/SurfFoam.js';
import { Spray } from './fx/Spray.js';
import { SeaDetail } from './ocean/SeaDetail.js';
import { MarineSnow } from './fx/MarineSnow.js';
import { AirMotes } from './fx/AirMotes.js';
import { StationMotes, loadStationDustAmount } from './fx/StationMotes.js';

import { Underwater, LENS_REACH } from './post/Underwater.js';
import { PostFX } from './post/PostFX.js';
import { AirHaze, hazeDensityForVisibility } from './post/AirHaze.js';
import { RoomAir } from './post/RoomAir.js';
import { ROOM_AIR_LAYOUT } from './world/flannan/RoomAirLayout.js';
import { FlyCamera } from './player/FlyCamera.js';
import { Player } from './player/Player.js';
import { NightVision } from './player/NightVision.js';
import { loadCameraBob } from './player/CameraComfort.js';
import { Game } from './game/Game.js';
import { STAND } from './game/FishStand.js';
import { CHANDLERY } from './game/Chandlery.js';
import { BoatController } from './player/BoatController.js';
import { BoatSpray } from './player/BoatSpray.js';
import { WakeSim } from './ocean/WakeSim.js';
import { Vegetation } from './world/Vegetation.js';
import { SoundScape } from './audio/SoundScape.js';
import { StationSound } from './audio/StationSound.js';
import { stationAcoustics } from './world/flannan/StationAcoustics.js';
import { stationLightBounds, handLampBounds } from './world/flannan/StationLighting.js';
import { setFloorContacts } from './world/flannan/StationMaterials.js';
import { configureHandLampLight, updateHandLampLight } from './station/HandLampLight.js';
import { HandLampShadows } from './station/HandLampShadows.js';
import { updateCameraVelocity, useStaticVelocity } from './post/CameraVelocity.js';

const _up = new Vector3( 0, 1, 0 );
const _sun = new Vector3(), _moon = new Vector3(), _key = new Vector3();

export class App {

	constructor() {

		this.nightVision = new NightVision();
		this.settings = {
			timeOfDay: 16.2,
			sunAzimuth: 0, // degrees: turns the sun's daily path about the vertical
			timeSpeed: 0, // hours per real second
			exposure: 0.55,
			renderScale: 1, // internal resolution (the temporal upscaler reconstructs the output), Performance tab
			guidance: true,
			cameraBob: loadCameraBob(),
		};
		this.qs = new URLSearchParams( location.search );
		if ( this.qs.has( 'morningPreview' ) ) this.qs.set( 'setting', 'flannan' );
		if ( this.qs.has( 'stormPreview' ) || this.qs.has( 'returningLightPreview' ) || this.qs.has( 'coastPreview' ) || this.qs.has('laterWatchPreview') ) this.qs.set( 'setting', 'flannan' );
		if ( this.qs.has( 'weatherObservationsPreview' ) ) this.qs.set( 'setting', 'flannan' );
		if ( this.qs.has( 'interiorPreview' ) ) { this.qs.set( 'setting', 'flannan' ); this.qs.set( 'chapterPreview', 'kitchen' ); }
		this.isArrivalAtmosphere = this.qs.has( 'arrivalAtmospherePreview' );
		if ( this.isArrivalAtmosphere ) {
			this.qs.set( 'arrivalPreview', '' );
			this.qs.set( 'setting', 'flannan' );
		}
		this.isVRPreview = configurePreview( this.qs );
		this.isWeatherPreview = configureSeaPreview( this.qs );
		const chosenScale = this.qs.has( 'scale' ); // (configureMobile sets one too: a starting point, not a choice)
		this.isMobile = configureMobile( this.qs );
		this.autoResolution = ! chosenScale;
		// The anachronistic dev toy has an exploration entry point; no story save is opened.
		if ( this.qs.has( 'disco' ) ) this.qs.set( 'playground', '' );
		if ( this.qs.has( 'devWeapons' ) || this.qs.has( 'playground' ) ) this.qs.set( 'nostory', '' );
		// ?syncPipelines: compile pipelines synchronously (software rendering, tools/shots)
		if ( this.qs.has( 'syncPipelines' ) ) GPU.syncPipelines = true;
		if ( this.qs.has( 'serialPipelines' ) ) GPU.serialPipelines = true;
		// where and when (src/sky/Setting.js): ?setting=flannan puts the sky over the Flannan Isles on
		// 15 December 1900 (a real sun and moon); the default is Tidewater's tropical sky
		// (the demo, Seven Hunters, is the default; ?setting=tidewater for the fishing game)
		this.setting = new Setting( this.qs.get( 'setting' ) || 'flannan' );
		if ( this.setting.date ) this.settings.timeOfDay = 12.4; // a winter noon: the sun at 8°
		this.moonLight = 1; // moonlight relative to a full moon overhead (updateSun)

	}

	async init( onProgress = () => {} ) {

		const qs = this.qs;
		const vrPreview = this.isVRPreview;
		const compactWater = vrPreview || this.isMobile;
		const questRendering = vrPreview && ! qs.has( 'xrLegacy' );
		if ( vrPreview ) this.settings.timeSpeed = 0;
		// report a stage, then let the page paint it before the (synchronous) stage work starts
		const progress = async ( p, text, until ) => {

			onProgress( p, text, until );
			if ( typeof requestAnimationFrame === 'function' ) await new Promise( ( r ) => requestAnimationFrame( () => setTimeout( r, 0 ) ) );

		};
		await progress( 0.02, 'Starting WebGPU…' );
		const engine = this.engine = new Engine( document.getElementById( 'app' ) );
		// These fetches and CPU decoders are independent of the GPU device.
		// Observe early rejections now, then propagate them at the normal await.
		const island = this.setting.key === 'flannan' ? loadFlannanData() : null;
		const rower = island && Boatman.loadAsset();
		island?.catch( () => {} );
		rower?.catch( () => {} );
		await engine.init( { xrCompatible: vrPreview && qs.get( 'xrBackend' ) !== 'webgl' && typeof globalThis.XRGPUBinding === 'function' } );
		// systems take `renderer` first as in the three.js version: it is the Engine now (GPU access is global)
		const renderer = engine;
		const { scene, camera } = engine;
		// the near clip plane is the lens: it slices the water surface at the waterline (see Underwater)
		camera.near = 0.1;
		camera.updateProjectionMatrix();
		this.renderer = renderer;
		this.scene = scene;
		this.camera = camera;

		// the Flannans see Lewis and Harris up to ~100 km away, St Kilda at 71-78 km
		if ( this.setting.key === 'flannan' ) {

			camera.far = 150000;
			camera.updateProjectionMatrix();

		}

		this.input = new Input( engine.domElement, { touch: this.isMobile } );
		this.fly = new FlyCamera( camera, engine.domElement, this.input );
		this.fly.setPose( new Vector3( 20, 6, - 20 ), Math.PI * 0.9, - 0.12 );

		// ---------------------------------------------------------------- sky
		await progress( 0.04, 'Building the atmosphere…' );
		this.atmosphere = new Atmosphere( renderer );
		this.sky = new Sky( this.atmosphere );
		if ( ! qs.has( 'noClouds' ) ) {

			// sky-pro-webgpu's clouds ("Partly cloudy"); ?oldClouds: the previous ones
			this.clouds = qs.has( 'oldClouds' ) ? new Clouds( renderer, this.atmosphere ) : new SkyProClouds( renderer, this.atmosphere );
			if ( this.clouds.ready ) await this.clouds.ready;
			this.sky.clouds = this.clouds;
			// Broken winter cloud; artistic weather, not a reconstructed observation.
			if ( this.setting.key === 'flannan' ) this.clouds.coverage.value = 0.58;

		}

		// 3 cascades: 0-10 m (~1 cm texels, fine contact detail), 10-60 m, 60-400 m (rough far shadows);
		// contact-hardening filter sized by the sun's disc on the near cascade. Each cascade's depth range
		// is its light margin (200 m) + its extent, which keeps the depth bias small in metres.
		// Shadows come from the opaque and the late (transparent-pass) layers.
		this.csm = this.shadows = new SunShadows( { size: compactWater ? 1024 : 2048, splits: questRendering ? [ 12, 90 ] : [ 10, 60, 400 ], lightMargin: 200, normalBias: [ 0.015, 0.06, 0.3 ], bias: 0.00002, pcssCascades: questRendering ? 0 : 1, localShadowLayer: this.setting.key === 'flannan' } );
		this.shadows.layerMask = ( 1 << LAYERS.OPAQUE ) | ( 1 << LAYERS.TRANSPARENT );

		this.environment = new Environment( renderer, scene, this.sky );

		// ---------------------------------------------------------------- island
		await progress( 0.06, 'Shaping the island…' );
		// ?setting=flannan: Eilean Mòr from the real DEM, the light station on it and the coasts seen from
		// it (src/world/flannan); otherwise Tidewater's volcanic island and its village
		this.flannan = await island;
		this.terrainData = this.flannan ? new FlannanTerrainData( this.flannan.grids.island ) : new TerrainData();
		this.colliders = new Colliders();
		// the village flattens building pads into the heightmap: build it before any terrain
		// data is derived (shore field, GPU textures, meshes). The station grades its yard and tracks.
		await progress( 0.12, this.flannan ? 'Building the light station…' : 'Building the village…' );
		this.village = new Village( { scene, terrain: this.terrainData, colliders: this.colliders, build: this.flannan ? ( ctx, village ) => buildStation( { ...ctx, keeperStudy: true, morningStudy: this.qs.has( 'morningPreview' ) }, village ) : null } );
		// the lens, the doors and gate, the lantern's glass (they move: meshes of their own)
		if ( this.flannan ) assembleStation( this.village );
		if ( this.flannan ) setFloorContacts( this.village.materials.stationFloor, this.colliders.boxes, TOWER.floor );
		if ( this.flannan ) [ this.stationInterior, this.weatherInstruments ] = await Promise.all( [
			loadInteriorArchive( this.village ), loadWeatherInstruments( this.village ),
		] );
		if ( this.flannan && this.isArrivalAtmosphere ) this.village.materials.landingConcrete.uniforms.arrivalDetail.value = 1;
		if ( this.flannan && ! qs.has( 'noVeg' ) ) this.sward = new FlannanSward( { scene, terrain: this.terrainData, village: this.village, profile: questRendering && qs.get( 'grass' ) !== 'desktop' ? QUEST_SWARD : SWARD } );
		if ( ! qs.has( 'noVeg' ) && ! this.flannan ) {

			await progress( 0.14, 'Planting the island…' );
			this.vegetation = new Vegetation( { scene, terrain: this.terrainData, village: this.village } );
			useStaticVelocity( this.vegetation.group );

		}

		await progress( 0.19, 'Rolling in the swell…' );
		const swellDir = this.flannan ? [ Math.cos( - 20 * Math.PI / 180 ), Math.sin( - 20 * Math.PI / 180 ) ] : [ WORLD.swellDir.x, WORLD.swellDir.y ];
		this.shoreField = computeShoreField( this.terrainData, { res: 512, swellDir } );
		this.terrainGPU = new TerrainGPU( this.terrainData, this.shoreField );
		// terrain and rocks apply the heightfield sun shadow (long hill shadows) in their own lighting
		this.terrain = new Terrain( { scene, terrainData: this.terrainData, terrainGPU: this.terrainGPU, renderer, stoneTexture: this.flannan ? this.village.textures.textures.stoneGrainN : null } );
		if ( this.flannan ) this.terrain.material.uniforms.maritime.value = 1;
		this.rocks = new Rocks( { scene, terrain: this.terrain, village: this.village, colliders: this.colliders } );
		// Lewis, Harris, St Kilda and the other Seven Hunters, across the sea
		this.farShore = this.flannan ? new FarShore( this.flannan ) : null;
		if ( this.farShore ) {

			scene.add( this.farShore.group );
			useStaticVelocity( this.farShore.group );

		}
		// driftwood (CC0 photoscans), wrack, pebbles and village clutter
		this.debris = new Debris( { scene, terrain: this.terrain, village: this.village, vegetation: this.vegetation, rocks: this.rocks, colliders: this.colliders } );
		// these apply the heightfield sun shadow in their own lighting model (see UnderwaterLighting)
		this.terrain.mesh.material.appliesHillShadow = true;
		this.rocks.material.appliesHillShadow = true;

		// systems the Flannan Isles won't have (docs/PLAN.md §5.1) can be left out: ?noReef, ?noWhale,
		// ?noWildlife, ?noSnow, or ?lite for all of them and ?noCaustics (fewer pipelines: software
		// rendering, tools/shots)
		const FLANNAN_OFF = [ 'noReef', 'noWhale', 'noWildlife', 'noSnow', 'noCaustics' ];
		const off = ( k ) => qs.has( k ) || qs.has( 'lite' ) || ( !! this.flannan && FLANNAN_OFF.includes( k ) );
		await progress( 0.23, 'Growing the reef…' );
		this.reef = off( 'noReef' ) ? null : new Reef( { scene, terrain: this.terrainData, shoreField: this.shoreField } );

		this.boat = new BoatModel();
		// Precompile visits hidden meshes too. Keep the unused Tidewater boat out of the
		// Flannan render scene so its hull, glass, nets and shadow variants never compile.
		if ( ! this.flannan ) scene.add( this.boat.group );
		this.boat.group.position.copy( WORLD.boatDock.position );
		this.boat.group.rotation.y = WORLD.boatDock.heading;
		if ( this.flannan ) {

			// The modern fishing boat belongs to Tidewater; the story has its own landing boat.
			this.boat.group.position.set( 900, 0, 900 );
			this.boat.group.visible = false;

		}

		// ---------------------------------------------------------------- ocean
		await progress( 0.3, 'Simulating the ocean…' );
		// the Flannans in winter: a fresh south-westerly (force 5, blowing toward the north-east) over a long
		// Atlantic swell from the west-south-west. Directions in degrees, x east / z south, as the UI's.
		this.fft = new OceanFFT( renderer, this.flannan ? {
			local: { windSpeed: 9, windDirection: - 45, fetch: 300, spreadBlend: 0.85, swell: 0.05 },
			swell: { scale: 0.6, windSpeed: 8, windDirection: - 20, fetch: 2000, spreadBlend: 1.0, swell: 0.9, shortWavesFade: 0.1 },
		} : {} );
		if ( this.flannan ) {

			G.windDir.value.set( Math.cos( - Math.PI / 4 ), Math.sin( - Math.PI / 4 ) );
			G.windSpeed.value = 9;

		}
		if ( this.reef && this.reef.setOcean ) this.reef.setOcean( this.fft ); // coral / sea fan sway follows the simulated swell
		this.foamTexture = createFoamTexture( renderer );
		// the Flannans: one more level (to ~80 km: the sea horizon is 38 km from the lantern, farther from
		// above) and bounds that hold the sea as it curves away (FarShore.js CURVATURE)
		this.oceanLOD = new CDLOD( { gridSize: Number( qs.get( 'G' ) || 32 ), leafSize: 8, levels: this.flannan ? 13 : 12, minY: this.flannan ? - 800 : - 25, maxY: this.flannan ? 300 : 25 } );
		this.surface = new WaterSurface( { fft: this.fft, cdlod: this.oceanLOD, foamTexture: this.foamTexture } );
		this.surface.terrain = this.terrainGPU;
		this.surface.coastalSafe.value = this.flannan ? 1 : 0;
		this.coastal = this.flannan && ! vrPreview && ! qs.has( 'nostory' ) && ( ! qs.has('bench') || qs.has('coastalReview') ) ? new CoastalSurge( { terrain: this.terrainData, terrainGPU: this.terrainGPU, scene } ) : null;
		if ( this.coastal ) this.surface.coastal = this.coastal;
		this.surface.distanceDetail.value = this.isArrivalAtmosphere ? 1 : 0;
		this.extremeSea = this.flannan && ! compactWater ? new ExtremeSea( this ) : null;
		if ( this.extremeSea ) this.surface.extremeSea = this.extremeSea;
		this.seaDetail = new SeaDetail();
		this.surface.detail = this.seaDetail;
		this.shore = new ShoreWaves( this.terrainGPU );
		// Sheer geos need standing surf and spray, without the sandy bay's tube folds.
		if ( this.flannan ) this.shore.curl.value = 0;
		this.surface.shore = this.shore;
		// Cliffs need reflecting/run-up surf rather than the sandy bay's breaking lips.
		// Attach before WaterQuery and WaterMaterial first compose the surface shader.
		this.cliffSurge = this.flannan && ! vrPreview && ! qs.has( 'noCliffSurf' ) ? new CliffSurge( { scene, terrain: this.terrainData, terrainGPU: this.terrainGPU, shore: this.shore, coastal: this.coastal } ) : null;
		if ( this.cliffSurge ) this.surface.cliffSurf = this.cliffSurge;
		this.caustics = off( 'noCaustics' ) ? null : new Caustics( renderer, this.fft );
		if ( this.caustics ) this.caustics.detail = this.seaDetail;

		if ( ! qs.has( 'noSim' ) ) {

			this.shoreSim = new ShoreSim( renderer, { terrainGPU: this.terrainGPU, shore: this.shore } );
			this.surface.shoreSim = this.shoreSim;
			// WGSL: fn terrainWetness( xz: vec2f, h: f32 ) -> vec2f (x = wetness, y = sand foam)
			this.terrain.wetness = {
				modules: [ this.shoreSim.module ],
				code: /* wgsl */`
fn terrainWetness( xz: vec2f, h: f32 ) -> vec2f {
	let s = shoreSimSample( xz );
	let inside = shoreSimInside( shoreSimUvOf( xz ) );
	// outside the simulated region fall back to a static damp band
	let band = smoothstep( 0.45, 0.0, h );
	// foam left on the sand: the lace the water carried, stranded and popping (ShoreSim.sandFoam)
	return vec2f( max( s.y, band * ( 1.0 - inside ) ), shoreSimSandFoam( xz, s, h ) );
}`,
			};
			this.terrain.finalizeMaterial();
			// surf-zone foam look (whitewater, lace) used by the water shader
			this.surfFoam = new SurfFoam( { shoreSim: this.shoreSim } );
			this.surface.foamShading = ( args ) => this.surfFoam.shading( args );

		}

		// how much of the underwater lighting each group needs (sampler budget, see UnderwaterLighting)
		const underwaterMode = ( root, m ) => root && root.traverse( ( o ) => {

			if ( o.material ) for ( const mat of Array.isArray( o.material ) ? o.material : [ o.material ] ) mat.underwaterLighting = m;

		} );
		underwaterMode( this.village.group, 'lite' );
		underwaterMode( this.boat.group, 'lite' );
		if ( this.vegetation ) underwaterMode( this.vegetation.group, 'none' );

		// (the station's tower and keepers' room are dark inside: their ambient light is cut)
		const interiors = this.flannan ? [
			[ { cyl: [ 0, 0, TOWER.rIn + 0.3, TOWER.floor - 0.5, TOWER.deck - 0.05 ] }, 0.14 ],
			[ { box: [ ROOM.x0 - 0.3, TOWER.floor - 0.5, ROOM.z0 - 0.3, ROOM.x1 + 0.3, ROOM.ceiling + 0.3, ROOM.z1 + 0.3 ] }, 0.09 ],
			...[ KITCHEN, BERTH ].map( R => [ { box: [ R.x0 -0.3, TOWER.floor -0.5, R.z0 -0.3, R.x1 +0.3, ROOM.ceiling +0.3, R.z1 +0.3 ] }, 0.09 ] ),
			[ {box:[-21.7,TOWER.floor-.5,-1.5,-9.3,ROOM.ceiling+.3,5.7]}, .09 ],
		] : [];
		this.underwaterLighting = installUnderwaterLighting( {
			fft: this.fft, caustics: this.caustics, clouds: this.clouds, terrain: this.terrainGPU,
			shore: this.shore, surface: this.surface, shoreSim: this.shoreSim, interiors,
		} );

		// sunlight bounced off the ground (one diffuse bounce, re-baked with the terrain sun shadow)
		installGroundBounce( { terrain: this.terrainGPU, clouds: this.clouds } );
		this.sceneRenderer = new SceneRenderer( engine.meshRenderer, scene, camera );
		// the water's refraction source: the scene below the water only, half resolution
		this.refraction = new RefractionPass( { meshRenderer: engine.meshRenderer, scene, camera, sceneRenderer: this.sceneRenderer, scale: 0.5, highestWater: compactWater ? null : ( sea ) => this.surface.highest( sea ) } );
		if ( ! compactWater ) this.sceneRenderer.onBeforeWater = () => this.refraction.render( G.seaLevel.value );
		if ( this.sky.background ) this.sceneRenderer.background = this.sky.background;
		// lanterns, lamp posts, path lights, lit windows, the boat's cabin / navigation lights and the
		// flashlight (L): nearest few packed into one small uniform array each frame
		this.localLights = new LocalLights();
		addVillageLights( this.localLights, this.village );
		addBoatLights( this.localLights, this.boat );
		if ( this.flannan ) {

			// the lamp in the lens (src/station/Lamp.js scales it with the flame), the signal lamp on the
			// walkway (the story flashes it)
			const src = this.localLights.sources.find( ( l ) => l.kind === 'lantern' && l.position.y > STATION.focal - 2 );
			if ( src ) {

				src.range = 6;
				src.intensity = 8;
				src.flicker = 0.03;
				src.always = true; // Burner state, rather than the sky, controls this visible flame.
				src.scale = 0;

			}

			this.lamp = new Lamp( { lens: this.village.station.moving.lens, lensMaterial: this.village.station.moving.lensMaterial, burnerMaterial: this.village.station.moving.burnerMaterial, light: src, origin: new Vector3( 0, this.village.station.focal, 0 ) } );
			const sp = TOWER.signal, sd = new Vector3( sp.x, 0, sp.z ).normalize();
			this.signalLight = this.localLights.add( { position: sp.clone().addScaledVector( sd, 0.15 ), dir: sd, cosInner: 0.9, cosOuter: 0.5, color: new Color( 1, 0.82, 0.55 ), intensity: 9, range: 9, kind: 'signal', scale: 0 } );
			this.curvature = CURVATURE;
			// daylight through the tower's four small windows and the keepers' room's two (by day only)
			for ( const [ deg, h ] of [ [ 90, 6.4 ], [ 0, 9.4 ], [ - 90, 12.4 ], [ 180, 14.9 ] ] ) {

				const a = deg * Math.PI / 180, n = new Vector3( - Math.cos( a ), - 0.25, - Math.sin( a ) ).normalize();
				this.localLights.add( { position: new Vector3( Math.cos( a ) * ( TOWER.rIn - 0.15 ), STATION.yard + h + 0.3, Math.sin( a ) * ( TOWER.rIn - 0.15 ) ), dir: n, cosInner: 0.3, cosOuter: - 0.4, color: new Color( 0.82, 0.88, 1.0 ), intensity: 2.2, range: 7, kind: 'daylight', day: true } );
				this.localLights.add( { position: new Vector3( Math.cos( a ) * ( TOWER.rIn - .15 ), STATION.yard + h + .3, Math.sin( a ) * ( TOWER.rIn - .15 ) ), dir: n, cosInner: .2, cosOuter: -.35, color: new Color( .53, .66, .83 ), intensity: .22, range: 5, kind: 'windowBounce' } );

			}

			for ( const [ x, z, nz ] of [ [ - 6.5, ROOM.z0 + 0.25, 1 ], [ - 7.6, ROOM.z1 - 0.25, - 1 ] ] ) {

				this.localLights.add( { position: new Vector3( x, TOWER.floor + 1.6, z ), dir: new Vector3( 0, - 0.3, nz ).normalize(), cosInner: 0.2, cosOuter: - 0.5, color: new Color( 0.85, 0.9, 1.0 ), intensity: 1.6, range: 7, kind: 'daylight', day: true } );

			}
			// Faint blue spill at the same window apertures after dark; the warm
			// oil lamps do the reading light. Keep the stair dark enough for the
			// carried lantern to matter, with a little bounce at its thresholds.
			for ( const [ x, y, z, nx, nz, intensity, range ] of [
				[ - 6.5, TOWER.floor + 1.7, ROOM.z0 + 0.2, 0, 1, 0.28, 5.5 ],
				[ - 7.6, TOWER.floor + 1.7, ROOM.z1 - 0.2, 0, - 1, 0.22, 5 ],
			] ) this.localLights.add( { position: new Vector3( x, y, z ), dir: new Vector3( nx, - 0.3, nz ).normalize(), cosInner: 0.1, cosOuter: - 0.7, color: new Color( 0.53, 0.66, 0.83 ), intensity, range, kind: 'windowBounce' } );
			for ( const light of this.localLights.sources ) {
				if ( [ 'lamp', 'kitchenLamp', 'kitchenFire', 'daylight', 'windowBounce' ].includes( light.kind ) ) light.bounds = stationLightBounds( light.position );
			}
			// a 1900 keeper's storm lantern, not a torch: carried at your side, lighting all round it
			// (src/station/HandLamp.js). It starts in your hand; the story stands it on the keepers' room
			// table for you to take. ?handlamp: carried and lit (the review shots)
			this.handLamp = new HandLamp();
			this.handLamp.carried = true;
			this.handLamp.setRest( new Vector3( - 4.95, TOWER.floor + 0.74, 3.12 ), 0.4 );
			if ( this.qs.has( 'handlamp' ) ) this.handLamp.lit = true;
			this.handLamp.glow = this.handLamp.lit ? 1 : 0;
			scene.add( this.handLamp.group );
			this.keeperHands = new KeeperHands(this);
			const fl = this.localLights.flashlight;
			configureHandLampLight( fl, this.handLamp );
			this.handLampShadows = new HandLampShadows( this.shadows, { size: compactWater ? 256 : 512 } );
			// ?lamp: lit and turning (the review shots)
			if ( this.qs.has( 'lamp' ) ) {

				this.lamp.lit = true;
				this.lamp.glow = 1;
				this.lamp.addWind( 1 );
				this.lamp.speed = 1;

			}

		}
		// rough, large or heavily overdrawn surfaces (ground, rocks, debris, foliage) take the local
		// lights as Lambert only; the village, pier and boat get the full BRDF (glints on wet wood, metal)
		for ( const root of [ this.terrain.mesh, this.rocks.group, this.debris && this.debris.group, this.vegetation && this.vegetation.group ] ) if ( root ) root.traverse( ( o ) => {

			if ( o.material ) for ( const m of Array.isArray( o.material ) ? o.material : [ o.material ] ) m.localLightsCheap = true;

		} );
		// the sea is not drawn inside the boat (its hull volume masks the surface)
		if ( ! compactWater && ! this.flannan ) this.sceneRenderer.addHullMask( this.boat.createHullVolumeGeometry(), this.boat.group );
		this.waterMaterial = new WaterMaterial( {
			xrPreview: questRendering,
			surface: this.surface, sky: this.sky, sceneCopy: this.sceneRenderer.opaqueCopy, sceneDepthHalf: this.sceneRenderer.opaqueDepthHalf.texture,
			refraction: compactWater ? null : this.refraction,
			hullMask: compactWater ? null : this.sceneRenderer.hullMaskRT.texture, hullMaskActive: compactWater ? null : this.sceneRenderer.hullMaskActive,
		} );
		this.waterMaterial.clouds = this.clouds;
		this.waterMaterial.beacon = !! this.flannan;
		this.ocean = new Mesh( this.oceanLOD.geometry, this.waterMaterial );
		this.ocean.frustumCulled = false;
		this.ocean.receiveShadow = true;
		this.ocean.layers.set( LAYERS.WATER );
		// Thin alpha-tested meshes (nets, cloth, wire traps) are drawn in the late pass: the screen-space
		// AO and the refraction copy only see the opaque pass, so they neither smear dark AO halos over
		// what is behind them nor receive the noisy AO of their own strands. The boat's window glass is
		// blended: in the late pass it goes over the water seen through it (drawn earlier it would be
		// painted over by the water).
		this.scene.traverse( ( o ) => {

			if ( ! o.isMesh ) return;
			if ( o.name === 'village_fabric' || o.name === 'village_nets' || o.name === 'boat-trap' || o.name === 'boat-glass' || o.name === 'station-glass' ) o.layers.set( LAYERS.TRANSPARENT );
			// The depthless flame, prism drum and hinged service pane need
			// the sky behind them before blending, just like the outer sash.
			if ( this.lamp && ( o.material === this.lamp.lensMaterial || o.material === this.lamp.burnerMaterial ) ) {
				o.layers.set( LAYERS.TRANSPARENT );
				o.renderOrder = o.material === this.lamp.burnerMaterial ? -2 : -1;
			}

		} );
		// Terrain and water place their vertices in the vertex shader (CDLOD), so three's default motion
		// vectors (previous frame = raw grid position) are garbage there. Both are still in the world or
		// nearly so: camera-only reprojection of the real world position is what the temporal resolve needs.
		// ( the water material writes its own velocity + waterline mask outputs )
		useStaticVelocity( this.terrain.mesh );
		useStaticVelocity( this.rocks.group );
		scene.add( this.ocean );

		this.query = new WaterQuery( renderer, this.surface );

		this.marineSnow = off( 'noSnow' ) ? null : new MarineSnow( { fft: this.fft, query: this.query } );
		if ( this.marineSnow ) scene.add( this.marineSnow.mesh );

		// ---- surf: plunging lips along the beach + spray particles (the breakers emit on the GPU;
		// spray.emit() / emitAlongPoints() for boat bow spray and splashes)
		this.spray = new Spray( renderer, { query: this.query, terrain: this.terrainGPU, sceneCopy: this.sceneRenderer.opaqueCopy, clouds: this.clouds } );
		if ( this.cliffSurge ) this.cliffSurge.spray = this.spray;
		scene.add( this.spray.mesh );
		if ( this.reef && this.reef.setSpray ) this.reef.setSpray( this.spray ); // splashes of leaping fish
		this.breakers = new Breakers( renderer, {
			surface: this.surface, shore: this.shore, terrainData: this.terrainData, sky: this.sky,
			spray: this.spray, clouds: this.clouds,
		} );
		scene.add( this.breakers.mesh );
		// dust, pollen, salt aerosol, seed fluff and gnats drifting around the camera
		this.airMotes = new AirMotes( { terrain: this.terrainGPU, clouds: this.clouds, csm: this.csm, reversedDepth: true } );
		scene.add( this.airMotes.mesh );
		// no pollen, seed tufts or gnats over the Flannans in December
		if ( this.flannan ) this.airMotes.intensity.value = 0;
		if ( this.flannan ) {
			this.stationMotes = new StationMotes( { clouds: this.clouds, amount: loadStationDustAmount() } );
			scene.add( this.stationMotes.mesh );
		}
		this.boatCtl = new BoatController( { model: this.boat, query: this.query, terrain: this.terrainData, colliders: this.colliders } );
		this.boatSpray = new BoatSpray( { boat: this.boatCtl, spray: this.spray } );
		// humpback cruising the deep water around the island (model fetched from public/models/whale)
		this.whale = off( 'noWhale' ) ? null : new Whale( { scene, terrain: this.terrainData, query: this.query, spray: this.spray } );
		if ( this.whale ) try {

			await this.whale.load();
			if ( this.reef && this.reef.setWhale ) this.reef.setWhale( this.whale ); // escort fish, foam and slick

		} catch ( e ) {

			console.warn( 'whale model failed to load', e );
			this.whale = null;

		}

		// interactive wake around the boat (Kelvin pattern, bow/stern waves, prop wash foam)
		this.wake = new WakeSim( renderer, { terrainGPU: this.terrainGPU, boat: this.boatCtl, colliders: this.colliders } );
		// The on-foot preview omits boat wake textures and uses the opaque scene
		// copy for water refraction, staying within mobile's 16-texture budget.
		if ( ! compactWater ) this.surface.wake = this.wake;
		this.player = new Player( { camera, input: this.input, terrain: this.terrainData, colliders: this.colliders, query: this.query, boat: this.boatCtl, reef: this.reef, comfort: this.settings } );
		this.player.ambientDrift = ( swimming ) => {
			const p = this.player.position;
			if ( swimming && this.extremeSea?.active ) {
				const flow = this.extremeSea.sample( p.x, p.z );
				return { x: Math.max( - 12, Math.min( 12, flow.u ) ), z: Math.max( - 12, Math.min( 12, flow.v ) ) };
			}
			return null;
		};
		if ( this.flannan ) {
			this.arrival = new BoatArrival( this );
			await progress( 0.33, 'Preparing the boatman…' );
			await this.arrival.boatman.load( await rower );
		}
		if ( this.flannan ) {

			// in the station's yard, inside the south gate, facing the tower
			const g = STATION.southGate, x = g.x + 1.5, z = g.z - 3;
			this.player.position.set( x, this.terrainData.heightAt( x, z ), z );
			this.player.yaw = Math.atan2( x - STATION.tower.x, z - STATION.tower.z );
			this.fly.setPose( new Vector3( - 42, 73.4, 44 ), Math.atan2( - 39, 41 ), 0.25 );

		}
		// birds, beach crabs, sanderlings (after spray / query / boat, which they use)
		this.wildlife = off( 'noWildlife' ) ? null : new Wildlife( {
			scene, renderer, terrain: this.terrainData, terrainGPU: this.terrainGPU, shore: this.shore,
			village: this.village, colliders: this.colliders, vegetation: this.vegetation, boat: this.boatCtl, boatModel: this.boat,
			query: this.query, spray: this.spray, csm: this.csm,
		} );
		this.freeCam = qs.has( 'fly' );
		// Only the three local gulls, without enabling Tidewater's tropical wildlife.
		this.islandGulls = this.flannan && ! qs.has( 'noWildlife' ) && ! qs.has( 'lite' ) ? new RevealGulls( { scene, csm: this.csm } ) : null;
		this.winterEcology = this.flannan && !qs.has('noWildlife') && !qs.has('lite') ? new WinterEcology({scene,csm:this.csm,terrain:this.terrainData}) : null;

		// ---------------------------------------------------------------- post
		await progress( 0.34, 'Preparing the shaders…' );
		this.underwater = new Underwater( {
			depthTexture: this.sceneRenderer.sceneRT.depthTexture, maskTexture: this.sceneRenderer.waterMaskTexture,
			query: this.query, caustics: this.caustics, fft: this.fft,
		} );
		// the camera's height above the water in the same frame (GPU query): decides the side the surface
		// is seen from where the triangle facing can't be trusted
		this.waterMaterial.cameraWaterHeightNode = this.query.cameraState().x;
		// aerial perspective, marine haze and volumetric sun shafts (post)
		this.haze = qs.has( 'noHaze' ) ? null : new AirHaze( {
			depthTexture: this.sceneRenderer.sceneRT.depthTexture, underwater: this.underwater, atmosphere: this.atmosphere,
			sky: this.sky, clouds: this.clouds, terrain: this.terrainGPU, csm: this.csm, beams: this.flannan ? Beams : null,
			coastalMist: !! this.flannan && ! qs.has( 'noCoastalMist' ),
		} );
		if ( this.flannan && this.haze ) this.roomAir = this.haze.roomAir = new RoomAir( {
			depthTexture: this.sceneRenderer.sceneRT.depthTexture, haze: this.haze,
			layout: ROOM_AIR_LAYOUT, localLights: this.localLights,
		} );
		this.post = new PostFX( renderer, { sceneRenderer: this.sceneRenderer, camera, underwater: this.underwater, clouds: this.clouds, sunDir: this.atmosphere.sunDir, haze: this.haze } );
		// visibility at sea level (km): ?vis=, or 30 km at the Flannans (Lewis shows on clearer days only);
		// review views may set their own (DebugViews `vis`), the others get this back
		if ( this.haze && ( qs.has( 'vis' ) || this.flannan ) ) this.haze.density.value = hazeDensityForVisibility( Number( qs.get( 'vis' ) ) || 30 );
		this.defaultHaze = this.haze ? this.haze.density.value : null;
		G.exposure.value = this.settings.exposure;
		if ( qs.has( 'scale' ) ) this.settings.renderScale = Number( qs.get( 'scale' ) ) || 1;
		this.setRenderScale( this.settings.renderScale );
		this.resolution = new AdaptiveResolution( { ceiling: this.isMobile ? Math.min( 0.7, this.settings.renderScale ) : 1, enabled: this.autoResolution } );
		this.frameTimer = new FrameTimer();
		// the Style Lab (src/style, docs/PLAN.md §4): ?style=poster | albumen | cyanotype
		this.style = new StyleDirector( this );
		this.style.set( qs.get( 'style' ) || 'photoreal' );

		// ---------------------------------------------------------------- audio
		// recorded field recordings (public/audio, credits in public/audio/CREDITS.md); ?noAudio turns it off
		this.audio = qs.has( 'noAudio' ) ? null : new SoundScape( { flannan: !! this.flannan } );
		// the station's machinery, doors and the sea in the geos
		this.stationSound = this.audio && this.flannan ? new StationSound( this.audio, { tower: TOWER } ) : null;
		if ( this.cliffSurge ) this.cliffSurge.audio = this.stationSound;
		if ( this.coastal ) this.coastal.onImpact = ( site, strength ) => { this.stationSound?.cliffImpact( site, strength ); this.stationSound?.fittingRattle( site, strength ); this.seaDread?.cliffImpact( site, strength ); };
		const storyWeather = !!this.flannan && !this.isVRPreview && !this.isWeatherPreview;
		this.seaWeather = this.isWeatherPreview || storyWeather ? new SeaWeather( this, {preset:storyWeather?'fresh':undefined} ) : null;
		if(storyWeather&&!qs.has('stormPreview'))this.seaWeather.reset();
		if ( this.isWeatherPreview ) this.settings.timeOfDay = 12.4;
		const storyTime = this.settings.timeOfDay;
		this.seaDread = this.isWeatherPreview && qs.has( 'seaDread' ) || storyWeather ? new SeaDread( this ) : null;
		if(storyWeather&&!qs.has('stormPreview')){this.seaDread.setEnabled(false);this.settings.timeOfDay=storyTime;}
		this.player.audio = this.audio;
		// the fishing game (rod, bites, catch, cooler, fish stand)
		this.game = this.flannan ? null : new Game( this );
		// the lanterns at Joe's fish stand and Marta's chandlery (lit from dusk like the village lamps);
		// positions are in each stall's frame (x right, z toward the customer), turned by its yaw
		if ( ! this.flannan ) for ( const [ s, lx, ly, lz ] of [ [ STAND, - 0.9, 1.85, 0.1 ], [ CHANDLERY, - 0.75, 1.58, - 1.45 ] ] ) {

			const c = Math.cos( s.yaw ), sn = Math.sin( s.yaw );
			const x = s.x + lx * c + lz * sn, z = s.z - lx * sn + lz * c;
			this.localLights.add( { position: new Vector3( x, this.terrainData.heightAt( s.x, s.z ) + ly, z ), color: new Color( 1.0, 0.72, 0.42 ), intensity: 5 * 1.5, range: 11, kind: 'lantern', flicker: 0.08 } );

		}

		this.boatCtl.onSlam = ( s ) => this.audio && this.audio.hullSlap( s );
		engine.domElement.addEventListener( 'click', () => {

			if ( window.__ui && window.__ui.isPointerOverUI ) return;
			this.input.requestLock();
			if ( this.audio ) this.audio.resume();

		} );

		this.profiler = new Profiler( renderer );
		for ( const [ i, face ] of ( this.handLampShadows?.faces || [] ).entries() ) this.profiler.track( 'lantern shadow ' + i, face );
		this.post.profiler = this.profiler;
		this.profiler.track( 'fft rows', this.fft.rowKernel );
		this.profiler.track( 'fft columns', this.fft.columnKernel );
		this.profiler.track( 'sky view', this.atmosphere.skyViewKernel );

		this.updateSun();
		installDebugViews( this );
		window.__app = this;
		this.gpu = GPU; // console / test access
		if ( this.flannan && qs.has( 'playground' ) && ! vrPreview && ! this.isMobile ) {
			await progress( 0.35, 'Assembling the Admiralty gravity manipulator…' );
			const { KeeperPlayground } = await import( './dev/KeeperPlayground.js' );
			this.settings.timeSpeed = 0;
			this.playground = new KeeperPlayground( this );
		}
		if ( this.flannan && qs.has( 'devWeapons' ) && ! vrPreview && ! this.isMobile ) {
			await progress( 0.35, 'Unpacking unauthorised keeper equipment…' );
			await this.toggleDevArmory();
		}

		// ---- compile pipelines asynchronously (keeps the page responsive), then prime a few
		// frames behind the loading screen so any remaining first-use stalls happen there
		// stage weights: in the browser the pipeline compile below takes far longer than everything before it
		await progress( 0.36, 'Compiling shaders…', 0.95 );
		if ( this.flannan && stageArrivalWarmup( qs ) ) {

			engine.meshRenderer.deferMaterial = ( material, pass ) => pass.kind !== 'depth' && (
				material.userData.warmup === 'station' ||
				( material === this.waterMaterial && material._hull && material.hullOverride === 0 )
			);

		}
		this.handLampShadows?.prepare( this.scene );
		await this.precompile();
		await progress( 0.96, 'Warming up…' );
		for ( let i = 0; i < 2; i ++ ) {

			this.frame( 1 / 60 );
			await GPU.queue.onSubmittedWorkDone();

		}
		if ( engine.meshRenderer.deferMaterial ) {
			const parallel = ! this.isMobile && navigator.hardwareConcurrency >= 8;
			const pipelines = [ ...engine.meshRenderer.pipelines.values() ];
			// Only the discard-free water variant is optional. Never make
			// landing wait for a performance optimization with identical output.
			this.openWater = pipelines.find( p => p.material === this.waterMaterial && ! p.handle.promise && ! p.handle.pipeline )?.handle;
			const required = pipelines.map( p => p.handle ).filter( h => h !== this.openWater );
			this.sceneWarmup = new SceneWarmup( required, { concurrency: parallel ? 3 : 1 } );
		}

	}

	startSceneWarmup() {

		if ( ! this.sceneWarmup || this.stationReady ) return;
		this.stationReady = this.sceneWarmup.start().then( async () => {

			this.engine.meshRenderer.deferMaterial = null;
			await GPU.pipelinesReady();

		} );
		// Keep the rejection handled while the player reads. The landing
		// awaits stationReady directly, so it still reports required failures.
		this.waterReady = this.stationReady.then( async () => {

			if ( this.openWater ) {
				await this.openWater.start();
				if ( ! this.openWater.pipeline ) return;
			}
			this.waterMaterial.hullOverride = null;

		} ).catch( error => console.error( 'Scene warmup:', error ) );

	}

	async ensureSceneReady() {

		if ( ! this.sceneWarmup ) return GPU.pipelinesReady();
		this.startSceneWarmup();
		return this.stationReady;

	}

	// the camera jumped (a review view, a teleport): nothing temporal carries over to the new shot
	cameraCut() {

		if ( this.post && this.post.cut ) this.post.cut();
		if ( this.clouds && this.clouds.resetHistory ) this.clouds.resetHistory();

	}

	// Discover every pipeline, including hidden meshes and both water/hull-mask variants.
	// Wait for opening shaders here; explicitly marked station materials may remain queued
	// for the crossing. Full-warmup routes compile everything behind the loading screen.
	async precompile() {

		const mr = this.engine.meshRenderer;
		const refr = this.refraction.enabled;
		// compute / post pipelines were requested while the systems were built: let them finish first
		// (the frame below would otherwise compile each one again, synchronously); the post chain
		// builds its passes on first use, so build it now
		if ( ! this.post._built ) {

			this.post._build();
			this.post._outW = 0; // as PostFX.beginFrame: size the new targets

		}

		await GPU.pipelinesReady();
		mr.precompiling = true;
		this.refraction.enabled = true;
		const sr = this.sceneRenderer, hm = sr.hullMaskRT;
		if ( sr.hullMasks.length ) mr.render( sr.hullMaskScene, {
			label: 'hull mask', kind: 'color', camera: this.camera, colorViews: [ hm.texture.view() ], colorFormats: hm.formats,
			clearColors: [ [ 0, 0, 0, 0 ] ], depthView: hm.depthTexture.view(), depthFormat: DEPTH_FORMAT, clearDepth: 0, cull: false,
		} );
		try {

			// both water variants: with the hull-mask discard (a hull on screen) and without
			for ( const hull of [ 0, 1 ] ) {

				this.waterMaterial.hullOverride = hull;
				this.frame( 1 / 60 );

			}

		} catch ( e ) {

			console.warn( 'precompile failed', e );

		}

		// The masked shader already checks hullActive per draw. It works in
		// either view while the faster, discard-free variant compiles.
		this.waterMaterial.hullOverride = mr.deferMaterial && this.waterMaterial._hull ? 1 : null;
		mr.precompiling = false;
		this.refraction.enabled = refr;
		await GPU.pipelinesReady();
		await GPU.queue.onSubmittedWorkDone();

	}

	// ---------------------------------------------------------------- sun / sky

	updateSun() {

		const s = this.settings;
		// the setting's sun and moon for this time of day (src/sky/Setting.js), turned by the azimuth option
		const sky = this.setting.update( s.timeOfDay );
		const turn = MathUtils.degToRad( s.sunAzimuth || 0 );
		const dir = _sun.copy( sky.sun ).applyAxisAngle( _up, turn );
		// the sky is always scattered sunlight, even with the sun below the horizon (twilight)
		this.atmosphere.sunDir.value.copy( dir );
		// below the horizon the moon takes over as the key light
		const night = MathUtils.smoothstep( - dir.y, 0.02, 0.18 );
		G.night.value = night;
		this.sky.starIntensity.value = night;
		this.sky.setStarTime( sky.ut, this.setting.lat, this.setting.lon, turn );
		const moon = _moon.copy( sky.moon ).applyAxisAngle( _up, turn );
		this.sky.moonDir.value.copy( moon );
		// a dated sky has a real moon: its phase shows, and it is not always up (moonless nights are
		// nearly dark; a trace of starlight and airglow remains)
		this.sky.moonShade.value = sky.dated ? 1 : 0;
		const moonUp = sky.dated ? MathUtils.smoothstep( moon.y, - 0.03, 0.12 ) : 1;
		this.sky.moonLight.value = sky.dated ? sky.moonIllumination * moonUp : 1;
		this.moonLight = sky.dated ? Math.max( 0.06, sky.moonIllumination * moonUp ) : 1;

		// key light: the sun until it is well below the horizon (it gives no direct light in
		// twilight anyway), then the moon (kept a little above the horizon while it is down: its
		// light is almost nothing then, but shadows from below the ground would be wrong)
		let light = dir;
		if ( dir.y <= - 0.07 ) {

			light = moon;
			if ( sky.dated && moon.y < 0.12 ) light = _key.set( moon.x, 0, moon.z ).normalize().multiplyScalar( Math.sqrt( 1 - 0.12 * 0.12 ) ).setY( 0.12 );

		}

		G.sunDir.value.copy( light );

	}

	applyAtmosphereReadback() {

		const a = this.atmosphere;
		if ( ! a.sunTransmittance ) return;
		const sunTrue = a.sunDir.value;
		const sunUp = sunTrue.y > - 0.07; // same switch as updateSun()
		const T = a.sunTransmittance;
		const horizonFade = MathUtils.smoothstep( sunTrue.y, - 0.03, 0.02 );
		let c;
		if ( sunUp ) c = new Color( T[ 0 ], T[ 1 ], T[ 2 ] ).multiplyScalar( SUN_ILLUMINANCE * horizonFade );
		else c = new Color( 0.6, 0.7, 1.0 ).multiplyScalar( 0.12 * G.night.value * this.moonLight );
		// Under a cloud deck almost no light arrives straight from the sun or moon.
		const o = a.overcast.value;
		c.r *= 1 - o * 0.97; c.g *= 1 - o * 0.96; c.b *= 1 - o * 0.95;
		G.sunColor.value.copy( c );
		const irr = a.skyIrradiance;
		const nightAmb = 0.012 * G.night.value * ( 0.35 + 0.65 * this.moonLight );
		G.skyIrradiance.value.setRGB( irr[ 0 ] + nightAmb * 0.6, irr[ 1 ] + nightAmb * 0.7, irr[ 2 ] + nightAmb );
		G.horizonColor.value.setRGB( a.horizon[ 0 ], a.horizon[ 1 ], a.horizon[ 2 ] );

	}

	// T: let the day run (about 8 minutes per day) or stop it
	toggleTime() {

		const s = this.settings;
		if ( s.timeSpeed !== 0 ) {

			this._timeSpeed = s.timeSpeed;
			s.timeSpeed = 0;

		} else {

			s.timeSpeed = this._timeSpeed || 0.05;

		}

		if ( this.ui ) {

			this.ui.s.advance = s.timeSpeed !== 0;
			this.ui.ui.refresh();
			this.ui.ui.toast( s.timeSpeed !== 0 ? 'Time running' : 'Time paused' );

		}

	}

	// L at the Flannans: light the storm lantern in your hand, or put it out
	toggleHandLamp() {

		const H = this.handLamp, toast = ( t, ms ) => this.ui && this.ui.ui.toast( t, ms );
		if ( ! H.carried ) {

			toast( 'You have no lamp. There is a storm lantern on the table in the keepers\' room.', 4200 );
			return;

		}

		H.lit = ! H.lit;
		H.adjustWick?.();
		if ( this.stationSound ) this.stationSound.handLamp( H.lit, H.lightPosition );
		toast( H.lit ? 'You light the lantern' : 'You put the lantern out' );
		if ( this.story ) this.story.save();

	}

	// Free (debug) camera on F; the walker / boat resumes where it was left.
	setFreeCam( on ) {

		if ( on === this.freeCam ) return;
		this.freeCam = on;
		if ( on ) {

			const e = new Euler().setFromQuaternion( this.camera.quaternion, 'YXZ' );
			this.fly.setPose( this.camera.position.clone(), e.y, e.x );
			this.fly.velocity.set( 0, 0, 0 );

		} else if ( this.player.mode !== 'boat' && this.player.mode !== 'deck' ) {

			this.dropPlayerAtCamera();

		}

	}

	// Leaving the free camera: the player continues from where the camera is, facing the same way,
	// and falls from there (swimming at once if the camera is under water).
	dropPlayerAtCamera() {

		const p = this.player, c = this.camera.position;
		const e = new Euler().setFromQuaternion( this.camera.quaternion, 'YXZ' );
		p.yaw = e.y;
		p.pitch = MathUtils.clamp( e.x, - 1.5, 1.5 );
		p.velocity.set( 0, 0, 0 );
		const ground = Math.max( this.terrainData.heightAt( c.x, c.z ), this.colliders.groundHeightAt( c.x, c.z, c.y ) );
		const water = this.cameraWaterHeight ?? 0;
		if ( c.y < water ) {

			p.mode = 'swim';
			p.position.set( c.x, Math.max( c.y - 0.16, ground + 0.3 ), c.z );

		} else {

			// drop from where the camera is: gravity brings you down onto the ground or a deck, or into
			// the sea (the walker starts swimming once it is out of its depth)
			p.mode = 'walk';
			p.position.set( c.x, Math.max( c.y - 1.62, ground ), c.z );
			p.grounded = false;

		}

		p.waterH = water;
		p.waterMean = water;

	}

	// ---------------------------------------------------------------- loop

	start() {

		this.engine.start( ( dt, t ) => {

			this.adaptResolution();
			this.frame( dt, t );

		} );

	}

	updateFPS( dt ) {

		const f = this._fps || ( this._fps = { el: document.getElementById( 'fps' ), acc: 0, n: 0, worst: 0 } );
		f.acc += dt;
		f.n ++;
		f.worst = Math.max( f.worst, dt );
		if ( f.acc >= 0.5 ) {

			const fps = f.n / f.acc;
			let text = `${ fps.toFixed( 0 ) } fps · ${ ( 1000 * f.acc / f.n ).toFixed( 1 ) } ms · max ${ ( f.worst * 1000 ).toFixed( 1 ) } ms`;
			if ( this.profiler && this.profiler.enabled ) {

				const p = this.profiler.result;
				text += ` · GPU c ${ p.compute.toFixed( 2 ) } r ${ p.render.toFixed( 2 ) }`;

			}

			if ( f.el ) f.el.textContent = text;
			this.fps = fps;
			f.acc = 0;
			f.n = 0;
			f.worst = 0;

		}

	}

	frame( dt ) {

		const t0 = performance.now();
		this._frame( dt );
		const ms = performance.now() - t0;
		this.cpuMs = this.cpuMs === undefined ? ms : this.cpuMs * 0.95 + ms * 0.05;

	}

	async toggleDevArmory() {

		if ( ! this.flannan || this.isMobile || this.xr?.active || this.isVRPreview ) return;
		if ( this.playground?.equipped ) this.playground.toggle();
		if ( this.devArmory ) { this.devArmory.toggle(); return; }
		if ( this._loadingArmory ) return;
		this._loadingArmory = true;
		try {
			const { DevArmory } = await import( './dev/DevArmory.js' );
			this.devArmory = await DevArmory.create( this );
			this.ui?.ui.toast( 'The Board did not authorise this. Hold left click / X to fire; G summons practice buoys; F8 holsters.', 6000 );
		} catch ( error ) {
			console.error( 'Dev armory:', error );
			this.ui?.ui.toast( 'Could not unpack the minigun. Press F8 to retry.' );
			if ( this.qs.has( 'devWeapons' ) ) throw error;
		} finally { this._loadingArmory = false; }

	}

	_frame( dt ) {

		if ( this.isMobile && document.hidden && ! this.qs.has( 'bench' ) ) return;
		this.mobile?.beforeFrame();
		GPU.beginFrame();
		FrameUniforms.fields.frameIndex.value = GPU.frame;
		const s = this.settings;
		this.updateFPS( dt );
		G.dt.value = dt;
		G.time.value += dt;
		if ( s.timeSpeed !== 0 ) s.timeOfDay = ( s.timeOfDay + dt * s.timeSpeed + 24 ) % 24;

		// ---- player / boat (boat physics first so the cameras follow this frame's pose)
		if ( this.input.hit( 'F8' ) ) this.toggleDevArmory();
		if ( this.playground && this.input.hit( 'F9' ) ) {
			if ( this.devArmory?.equipped ) this.devArmory.toggle();
			this.playground.toggle();
		}
		if ( this.input.hit( 'KeyF' ) ) this.setFreeCam( ! this.freeCam );
		if ( this.input.hit( 'KeyT' ) ) this.toggleTime();
		if ( this.input.hit( 'KeyL' ) ) {

			if ( this.handLamp ) this.toggleHandLamp();
			else {

				const on = this.localLights.toggleFlashlight();
				if ( this.ui ) this.ui.ui.toast( on ? 'Flashlight on' : 'Flashlight off' );

			}

		}

		if ( this.input.hit( 'KeyM' ) && this.audio ) {

			this.audio.setMuted( ! this.audio.muted );
			if ( this.ui ) this.ui.ui.toast( this.audio.muted ? 'Sound off' : 'Sound on' );

		}
		this.extremeSea?.update( dt );
		this.keeperSafety?.beforeFrame( dt );
		this.boatCtl.update( dt );
		this.boatSpray.update( dt );
		if ( ! this.isVRPreview && ! this.isMobile ) this.wake.update( dt );
		if ( this.xr?.active ) { /* The headset owns the camera and the preview walker. */ }
		else if ( this.freeCam ) this.fly.update( dt );
		else if ( ! this.story?.aboard && ! this.story?.islandReveal?.active && ! this.story?.towerTravel?.active && ! this.story?.cinematic && ! this.story?.cutsceneReview?.active ) this.player.update( dt );
		if ( this.game ) this.game.update( dt );
		if ( this.weatherPreview ) this.weatherPreview.update( dt );
		// the first night (src/story/Story.js) keeps the clock, the weather and the lamp; without it (the
		// review shots) the lamp just burns
		if ( this.story ) this.story.update( dt );
		else if ( this.lamp ) this.lamp.update( dt, 0 );
		this.story?.storm?.workProps?.update();
		this.keeperSafety?.afterFrame();
		this.story?.photography?.beforeRender();
		if ( ! this.story && this.qs.has( 'chimneySmoke' ) ) this.village.station?.moving.smoke.update( dt, this.camera, 1 );
		this.mobile?.update();
		if ( ! this.story && this.arrival?.group.visible && this.arrival.reviewView ) {
			this.arrival.pose( dt );
			this.arrival.reviewCamera();
		}
		if ( this.seaWeather ) this.seaWeather.update( dt );
		this.seaDread?.update( dt );
		this.devMenu?.update( dt );
		if ( this.flannan ) Beams.uniforms.pixel.value = MathUtils.degToRad( this.camera.fov ) / Math.max( 1, this.sceneRenderer.height );
		this.updateSun();
		const atLanternHeight = this.camera.position.y > TOWER.deck && this.camera.position.y < TOWER.deck + 4.6;
		const onBalcony = atLanternHeight && Math.hypot( this.camera.position.x, this.camera.position.z ) > 2.35;
		const outside = !! this.flannan && ( onBalcony || ! stationLightBounds( this.camera.position ) );
		const eyes = this.nightVision;
		const shielded = !! this.story?.firstWatch?.shieldsLantern;
		eyes.update( dt, { night: G.night.value, outside, lit: !! this.handLamp?.lit && ! shielded, glow: shielded ? 0 : this.handLamp?.glow || 0,
			glare: this.xr?.active || this.story?.signal || this.story?.cinematic ? 0 : eyes.lensGlare( this.camera, this.lamp ),
			underwater: this.camera.position.y < ( this.cameraWaterHeight ?? 0 ),
			paused: !! this.story?.ui.open || !! this.mobile?.paused || document.hidden } );
		this.sky.darkAdaptation.value = eyes.strength;
		// the world drops away below the camera with the Earth's curvature (FarShore.js)
		if ( this.flannan ) FrameUniforms.fields.curvature.value.set( CURVATURE, this.camera.position.x, this.camera.position.z, 0 );

		this.atmosphere.update( dt, this.camera.position.y );
		this.applyAtmosphereReadback();
		this.seaDread?.applyLighting();

		// ---- water simulation
		this.fft.update( dt );
		this.seaDetail.update( dt );
		this.query.setCamera( this.camera.position.x, this.camera.position.z );
		this.boatCtl.queueQueries();
		this.query.update();
		if ( this.query.cpuValid ) {

			const h0 = this.query.cpu[ 0 ];
			const h = Number.isFinite( h0 ) ? this.query.currentHeight( 0, this.camera.position, h0 ) : ( this.cameraWaterHeight ?? 0 );
			G.cameraUnderwater.value = this.camera.position.y < h - LENS_REACH ? 1 : 0;
			G.cameraWaterHeight.value = h;
			this.cameraWaterHeight = h;

		}

		if ( this.caustics ) this.caustics.update();
		// drawn while any part of the view can be under water (the specks above the surface are dropped)
		if ( this.marineSnow ) this.marineSnow.update( this.camera, this.camera.position.y < ( this.cameraWaterHeight ?? 0 ) + LENS_REACH );
		this.airMotes.update( dt, this.camera, this.cameraWaterHeight ?? 0 );
		this.stationMotes?.update( this.camera );
		if ( this.shoreSim ) this.shoreSim.update();
		this.underwaterLighting.update( this.camera );
		this.breakers.update( this.camera );
		if ( this.cliffSurge ) this.cliffSurge.update( dt, this.camera, this.seaWeather?.active ? this.seaWeather.state : null );
		this.spray.update();
		if ( this.clouds ) this.clouds.update( dt, this.camera );
		this.environment.update( dt );

		// ---- world
		this.oceanLOD.update( this.camera );
		this.terrain.update( this.camera );
		this.rocks.update( this.camera );
		if ( this.sward ) this.sward.update( this.camera );
		this.debris.update( this.camera );
		if ( this.reef ) this.reef.update( dt, this.camera.position );
		this.village.update( dt );
		this.stationInterior?.update( this.settings.timeOfDay );
		this.weatherInstruments?.update( this.story?.h ?? this.settings.timeOfDay );
		if ( this.vegetation ) this.vegetation.update( dt, this.camera );
		if ( this.whale ) this.whale.update( dt, this.camera );
		this.boat.update( dt );
		if ( this.wildlife ) this.wildlife.update( dt, this.camera, this.freeCam ? null : this.player );
		this.islandGulls?.update();
		this.winterEcology?.update(dt,this.camera,{daylight:1-G.night.value,wind:G.windSpeed.value,suppressed:!!this.story?.islandReveal?.active,paused:!!this.story?.ui.open||!!this.mobile?.paused||!!globalThis.document?.hidden});
		if ( this.devArmory ) this.devArmory.update( dt );
		this.playground?.update( dt );
		if ( this.handLamp ) {

			// the storm lantern: in your hand unless you are flying, at the signal lamp or at the telescope
			const st = this.story;
			const show = ( ! this.freeCam || this.handInView ) && ! ( st && ( st.signal || st.tel > 0.3 || st.cinematic || st.cutsceneReview?.active || st.photography?.capturing ) ) && ! this.devArmory?.canUse() && ! this.playground?.canUse();
			this.handLamp.update( dt, this.camera, { show, colliders: this.colliders, motion: this.keeperSafety?.state === 'braced' || this.settings.cameraBob === false ? .35 : this.keeperSafety?.state === 'swept' ? .65 : 1 } );
			const fl = this.localLights.flashlight;
			updateHandLampLight( fl, this.handLamp, this.flannan ? handLampBounds( this.handLamp.lightPosition ) : null, dt );

		}

		this.story?.next?.domestic?.update( dt, !! ( this.story.paused || this.story.ui.open || this.mobile?.paused || this.devMenu?.open || this.freeCam || this.ui?.ui?.photoMode || globalThis.document?.hidden ) );
		this.keeperHands?.update(dt);
		if ( this.flannan ) {
			const door = this.village.station.moving.doors.find( d => d.name === 'house' );
			const air = ( door?.open || 0 ) * Math.min( 1, G.windSpeed.value / 13 ) * ( .55 - .45 * G.windDir.value.x );
			this.localLights.draught += ( air - this.localLights.draught ) * ( 1 - Math.exp( -dt * 3 ) );
		}
		this.localLights.overcast = this.atmosphere.overcast.value;
		this.localLights.update( this.camera, dt );
		const indoorBounds = this.flannan && this.camera.position.y < TOWER.deck - .4
			? stationLightBounds( this.camera.position ) : null;
		if ( this.haze ) this.haze.indoorBounds = indoorBounds;
		this.roomAir?.update( this.camera );

		// ---- render
		this.seaDread?.beginRender();
		G.exposure.value = s.exposure * eyes.exposure * ( this.story?.firstWatch?.focusExposure || 1 );
		updateCameraVelocity( this.camera );
		this.post.lens.update( dt, this.camera.position.y < ( this.cameraWaterHeight ?? 0 ) );
		if ( this.post.flare ) {

			const sunY = this.atmosphere.sunDir.value.y;
			const evening = this.flannan && ( ! this.story || this.story.h < 24 )
				? MathUtils.smoothstep( 0.2 - sunY, 0, 0.15 ) : 0;
			const reveal = this.story?.islandReveal?.active;
			this.post.flare.cloudGlare.value = evening * 0.7;
			this.post.flare.strength.value = indoorBounds ? 0 : 1 + evening * ( reveal ? 14 : 9 );
			this.post.flare.anamorphic.value = evening * ( reveal ? 2 : 1.4 );
			this.post.flare.setDepthHeight( this.sceneRenderer.sceneRT.height );
			this.post.flare.update( this.camera, dt, { aboveWater: this.camera.position.y > ( this.cameraWaterHeight ?? 0 ) - 0.02 } );

		}

		// the post chain sets the TAAU jitter + internal size and writes the camera into the frame
		// uniforms (setFrameCamera); shadows then render with this frame's sun and camera
		this.style.update();
		if ( this.xr?.active ) this.xr.render();
		else {

			this.post.beginFrame();
			this.underwater.updateCamera( this.camera );
			this.shadows.render( this.scene, this.engine.meshRenderer, this.shadows.update( this.camera, G.sunDir.value ) );
			this.handLampShadows?.render( this.scene, this.engine.meshRenderer, this.localLights.enabled ? this.localLights.flashlight : null );
			this.sceneRenderer.render();
			if ( this.post.flare ) this.post.flare.kernel.dispatch( 1 );
			this.post.render();
			this.style.afterRender();
			this.post.endFrame();
			this.story?.photography?.afterRender();
			GPU.submit();

		}
		this.profiler.update( dt );
		this.seaDread?.endRender();

		this.updateAudio( dt );
		if ( this.ui ) this.ui.update( dt );
		this.input.endFrame();

	}

	// Internal render resolution relative to the output (0.5..1). Changing it re-creates the scene and
	// post targets. The clouds start over at a new size, as blocks for a few frames, so automatic
	// changes leave them at `cloudScale`.
	setRenderScale( v, cloudScale = v ) {

		const step = ( s ) => MathUtils.clamp( Math.round( s * 20 ) / 20, 0.5, 1 );
		this.settings.renderScale = step( v );
		this.post.setScale( step( v ) );
		if ( this.clouds ) this.clouds.resolutionScale = step( cloudScale );

	}

	// Automatic resolution on or off (Performance tab). Off keeps the present resolution.
	setAutoResolution( on ) {

		const r = this.resolution;
		this.autoResolution = r.enabled = on;
		if ( ! on ) return;
		r.reset();
		this.setRenderScale( r.scale );

	}

	// Only the running game calls this (start): benches and review shots keep the resolution they set.
	adaptResolution() {

		// (the true gap between frames: the engine caps dt)
		const now = performance.now(), interval = now - ( this._lastFrameAt ?? now );
		this._lastFrameAt = now;
		const r = this.resolution, timer = this.frameTimer;
		if ( ! r.enabled || this.qs.has( 'bench' ) ) return;
		// (while the station's shaders still compile in the background, slow frames say nothing)
		const active = ! document.hidden && ! this.xr?.active && ( ! this.sceneWarmup || this.sceneWarmup.ready );
		const scale = r.update( { interval, gpu: timer.take(), timed: timer.enabled, active } );
		if ( scale !== null ) this.setRenderScale( scale, r.ceiling );
		if ( active ) timer.begin();

	}

	updateAudio( dt ) {

		if ( ! this.audio || ! this.audio.enabled ) return;
		const cam = this.camera;
		const p = cam.position;
		const windGust = this.flannan ? gustAt( p.x, p.z, G.time.value, G.windDir.value ) : undefined;
		const f = this._af || ( this._af = { fwd: new Vector3(), up: new Vector3() } );
		cam.getWorldDirection( f.fwd );
		f.up.set( 0, 1, 0 ).applyQuaternion( cam.quaternion );
		const h = this.cameraWaterHeight ?? 0;
		const coast = this.terrainData.coastDistance( p.x, p.z ).d;
		// the station: indoors (the tower's shaft, the keepers' room), in the lantern, on the walkway
		let indoor = 0, inLantern = false, onWalkway = false, inRoom = false, acoustic = null;
		if ( this.flannan ) {

			const house = this.village.station.moving.doors.find( door => door.name === 'house' );
			const gallery = this.village.station.moving.doors.find( door => door.name === 'gallery' );
			acoustic = stationAcoustics( p, house?.open || 0, gallery?.open || 0 );
			( { indoor, inLantern, onWalkway, inRoom } = acoustic );
			if ( this.stationSound ) this.stationSound.update( dt, {
				...acoustic,
				listener: p, lampGlow: this.lamp ? this.lamp.glow : 0, lensTurning: !! this.lamp && this.lamp.speed > 0.2, lensSpeed: this.lamp?.speed || 0,
				indoor, inLantern, onWalkway, inRoom, roomClock: ROOM.clock, windGust, wind: G.windSpeed.value,
				cliffSynced: !! this.cliffSurge, rain: this.seaWeather?.active ? this.seaWeather.state.rain : 0,
				windDir: G.windDir.value, fireLit: !!this.story?.flags?.nextWatch?.fireLit, banked: !!this.story?.flags?.nextWatch?.banked,
				signalling: !!this.story?.signal, braced: !!this.keeperHands?.braced, carrying: !!this.handLamp?.carried, telescope: this.story?.tel || 0,
			} );

		}

		this.audio.update( dt, {
			indoor: acoustic?.shelter ?? indoor,
			listener: { position: p, forward: f.fwd, up: f.up },
			underwater: p.y < h ? 1 : 0,
			depthBelowSurface: Math.max( 0, h - p.y ),
			surfIntensity: Math.min( 1, this.shore.amplitude.value / 0.6 ),
			distanceToShore: Math.abs( coast ),
			coastDistance: coast,
			waveHeight: this.shore.amplitude.value * 2,
			windSpeed: G.windSpeed.value,
			windGust,
			windDir: G.windDir.value,
			daylight: 1 - G.night.value,
			nearPier: Math.abs( p.x - WORLD.pier.x ) < 12 && p.z > WORLD.pier.zStart - 5 && p.z < WORLD.pier.zEnd + 8,
			boat: this.arrival?.group.visible ? {
				active: false, rpm: 0, throttle: 0, speed: this.story?.ui.open ? 0 : this.arrival.speed,
				position: this.arrival.group.position, listenerInside: this.isArrivalAtmosphere && !! this.story?.aboard,
				wooden: this.isArrivalAtmosphere, visible: true, rowing: this.arrival.rowingActive,
				rowingTime: this.arrival.rowingTime, paused: this.arrival.rowingPaused,
			} : {
				active: this.boatCtl.driven, rpm: this.boatCtl.rpm, throttle: this.boatCtl.throttle, speed: this.boatCtl.velocity.length(),
				position: this.boat.group.position, listenerInside: this.player.mode === 'boat' && this.player.camMode === 'first',
			},
		} );

	}

}
