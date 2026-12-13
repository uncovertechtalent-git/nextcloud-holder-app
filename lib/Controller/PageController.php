<?php

declare(strict_types=1);

namespace OCA\Holder\Controller;

use OCA\Holder\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\Util;

class PageController extends Controller {
	public function __construct(IRequest $request) {
		parent::__construct(Application::APP_ID, $request);
	}

	/**
	 * The holder page: one frame per Nextcloud app, kept alive while another is in front.
	 */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/')]
	public function index(): TemplateResponse {
		Util::addScript(Application::APP_ID, 'holder');
		Util::addStyle(Application::APP_ID, 'holder');

		$response = new TemplateResponse(Application::APP_ID, 'main');
		// The panels are pages of this same server.
		$policy = new ContentSecurityPolicy();
		$policy->addAllowedFrameDomain("'self'");
		$response->setContentSecurityPolicy($policy);
		return $response;
	}
}
